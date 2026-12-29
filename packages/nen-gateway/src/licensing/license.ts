/**
 * License verification and enforcement — the gate every request runs behind.
 *
 * The Gateway is a paid product. A license is a signed token minted by the Nen
 * license authority (ML-DSA-65, dogfooding the same signing primitive the SDK
 * uses for webhooks). The token carries claims (customer, plan, features,
 * expiry) and a signature over those claims. The Gateway verifies the signature
 * against the embedded authority public key on every start and on refresh, so:
 *
 *   - a license cannot be forged or edited (signature covers the claims),
 *   - a license expires on its own (time-bound `exp`),
 *   - Nen can disable a deployed license remotely (revocation list / endpoint),
 *   - absence of a valid license flips the kill switch (`fail-closed`, default).
 *
 * Token format (URL-safe, single string):
 *   nen_lic_<base64url(claimsJSON)>.<base64url(signature)>
 */
import * as nen from '@withnen/core-crypto';
import { NEN_LICENSE_AUTHORITY_PUBLIC_KEY_B64, LICENSE_SIGNING_CONTEXT } from './keys';

const TOKEN_PREFIX = 'nen_lic_';

/** A Gateway capability a license may grant. */
export type LicenseFeature =
  | 'proxy'
  | 'metrics'
  | 'tracing'
  | 'audit'
  | 'tls'
  | 'sso';

/** Signed claims carried by a license token. */
export interface LicenseClaims {
  /** Unique license id — the handle used for revocation. */
  id: string;
  /** Customer / subject the license was issued to. */
  sub: string;
  /** Plan name (informational; features are the enforcement surface). */
  plan: string;
  /** Capabilities this license unlocks. */
  features: LicenseFeature[];
  /** Issued-at, seconds since epoch. */
  iat: number;
  /** Expiry, seconds since epoch. Omit for a non-expiring license. */
  exp?: number;
  /** Issuer — always the Nen license authority. */
  iss: string;
}

/** Why a license is (in)active. */
export type LicenseState = 'active' | 'expired' | 'revoked' | 'invalid' | 'missing';

export interface LicenseStatus {
  /** True only when the token is present, well-formed, signed, unexpired, unrevoked. */
  active: boolean;
  state: LicenseState;
  /** Human-readable reason, safe to log. */
  reason: string;
  claims?: LicenseClaims;
}

export interface VerifyLicenseOptions {
  /** Override the embedded authority key (tests / self-hosted authority). */
  authorityPublicKeyB64?: string;
  /** Current time in seconds since epoch (defaults to now). */
  nowSeconds?: number;
  /** License ids known to be revoked (offline revocation list). */
  revokedIds?: string[];
}

function b64urlEncode(bytes: Uint8Array): string {
  return nen
    .nen_to_base64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function b64urlDecode(s: string): Uint8Array {
  const padded = s.replace(/-/g, '+').replace(/_/g, '/');
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));
  return nen.nen_from_base64(padded + pad);
}

/** The exact bytes signed by / verified against the authority key. */
function signedBytes(claimsJSON: string): Uint8Array {
  return new TextEncoder().encode(`${LICENSE_SIGNING_CONTEXT}\n${claimsJSON}`);
}

/**
 * Verify a license token. Pure and synchronous — no network. Revocation here is
 * the offline list; remote revocation is layered on by {@link LicenseManager}.
 */
export function verifyLicense(
  token: string | undefined | null,
  options: VerifyLicenseOptions = {}
): LicenseStatus {
  if (!token || typeof token !== 'string') {
    return { active: false, state: 'missing', reason: 'no license configured' };
  }
  if (!token.startsWith(TOKEN_PREFIX)) {
    return { active: false, state: 'invalid', reason: 'malformed license token (bad prefix)' };
  }

  const body = token.slice(TOKEN_PREFIX.length);
  const dot = body.indexOf('.');
  if (dot < 0) {
    return { active: false, state: 'invalid', reason: 'malformed license token (no signature)' };
  }

  const claimsPart = body.slice(0, dot);
  const sigPart = body.slice(dot + 1);

  let claimsJSON: string;
  let claims: LicenseClaims;
  try {
    claimsJSON = new TextDecoder().decode(b64urlDecode(claimsPart));
    claims = JSON.parse(claimsJSON);
  } catch {
    return { active: false, state: 'invalid', reason: 'license claims are not valid JSON' };
  }

  // Verify the signature over the claims against the authority public key.
  const envAuthorityB64 =
    typeof process !== 'undefined' ? process.env?.NEN_LICENSE_AUTHORITY_PUBLIC_KEY : undefined;
  const authorityB64 =
    options.authorityPublicKeyB64 ?? (envAuthorityB64 || NEN_LICENSE_AUTHORITY_PUBLIC_KEY_B64);
  let signatureOk = false;
  try {
    const pk = nen.nen_from_base64(authorityB64);
    const sig = b64urlDecode(sigPart);
    signatureOk = nen.nen_verify_signature(pk, signedBytes(claimsJSON), sig);
  } catch {
    signatureOk = false;
  }
  if (!signatureOk) {
    return { active: false, state: 'invalid', reason: 'license signature verification failed', claims };
  }

  // Offline revocation.
  if (options.revokedIds && options.revokedIds.includes(claims.id)) {
    return { active: false, state: 'revoked', reason: `license ${claims.id} is revoked`, claims };
  }

  // Expiry.
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (typeof claims.exp === 'number' && now >= claims.exp) {
    return { active: false, state: 'expired', reason: `license expired at ${claims.exp}`, claims };
  }

  return { active: true, state: 'active', reason: 'license active', claims };
}

/**
 * Vendor-side helper: mint a signed license token with the authority SECRET key.
 * Kept here (not just in tests) so the same canonicalization is used to sign and
 * to verify. Never call this in a customer deployment — the secret key is
 * vendor-held.
 */
export function issueLicense(
  claims: Omit<LicenseClaims, 'iat' | 'iss'> & Partial<Pick<LicenseClaims, 'iat' | 'iss'>>,
  authoritySecretKey: Uint8Array
): string {
  const full: LicenseClaims = {
    iss: claims.iss ?? 'nen-license-authority',
    iat: claims.iat ?? Math.floor(Date.now() / 1000),
    ...claims,
  } as LicenseClaims;
  const claimsJSON = JSON.stringify(full);
  const sig = nen.nen_sign(authoritySecretKey, signedBytes(claimsJSON));
  return `${TOKEN_PREFIX}${b64urlEncode(new TextEncoder().encode(claimsJSON))}.${b64urlEncode(sig)}`;
}

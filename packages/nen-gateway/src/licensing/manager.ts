/**
 * LicenseManager — wraps a license token with enforcement + remote revocation.
 *
 * Enforcement modes:
 *   - `fail-closed` (default, correct for a paid product): if the license is
 *     missing / invalid / expired / revoked, the Gateway refuses traffic. This
 *     is the kill switch.
 *   - `fail-open`: allow traffic but surface a warning status — for grace
 *     windows or evaluation, chosen explicitly by the operator.
 *
 * Remote revocation gives Nen the ability to disable a *deployed* license
 * without shipping a new build: the manager periodically fetches a revocation
 * document and flips to `revoked` if the license id appears there (or the
 * document marks the whole deployment disabled).
 */
import {
  verifyLicense,
  type LicenseStatus,
  type LicenseFeature,
  type VerifyLicenseOptions,
} from './license';

export type EnforcementMode = 'fail-closed' | 'fail-open';

export interface LicenseManagerConfig {
  /** The license token (e.g. from NEN_LICENSE env var or config file). */
  token?: string | null;
  /** `fail-closed` (default) blocks traffic when inactive; `fail-open` warns. */
  enforcement?: EnforcementMode;
  /** Override the embedded authority key (tests / self-hosted authority). */
  authorityPublicKeyB64?: string;
  /** Statically-known revoked license ids (offline revocation). */
  revokedIds?: string[];
  /**
   * Optional URL returning a JSON revocation document:
   *   { "disabled"?: boolean, "revoked"?: string[] }
   * Polled on `refresh()`. `disabled: true` kills every license on this deploy.
   */
  revocationUrl?: string;
  /** Injectable fetch (tests). Defaults to global fetch. */
  fetchImpl?: typeof fetch;
  /** Clock override (seconds since epoch), tests. */
  nowSeconds?: () => number;
}

export class LicenseManager {
  private readonly config: LicenseManagerConfig;
  private remoteRevokedIds: string[] = [];
  private remoteDisabled = false;
  private cachedStatus: LicenseStatus;

  constructor(config: LicenseManagerConfig = {}) {
    this.config = config;
    this.cachedStatus = this.evaluate();
  }

  private verifyOptions(): VerifyLicenseOptions {
    return {
      authorityPublicKeyB64: this.config.authorityPublicKeyB64,
      revokedIds: [...(this.config.revokedIds ?? []), ...this.remoteRevokedIds],
      nowSeconds: this.config.nowSeconds ? this.config.nowSeconds() : undefined,
    };
  }

  private evaluate(): LicenseStatus {
    if (this.remoteDisabled) {
      return {
        active: false,
        state: 'revoked',
        reason: 'deployment disabled by the license authority',
      };
    }
    return verifyLicense(this.config.token, this.verifyOptions());
  }

  /** The current, cached license status (no network). */
  get status(): LicenseStatus {
    return this.cachedStatus;
  }

  get enforcement(): EnforcementMode {
    return this.config.enforcement ?? 'fail-closed';
  }

  /** True if traffic should be served right now. */
  isServing(): boolean {
    return this.cachedStatus.active || this.enforcement === 'fail-open';
  }

  /** True if the (active) license grants a capability. */
  hasFeature(feature: LicenseFeature): boolean {
    const features = this.cachedStatus.claims?.features;
    if (this.cachedStatus.active) return !!features && features.includes(feature);
    // fail-open: capabilities still require the claim to be present.
    return this.enforcement === 'fail-open' && !!features && features.includes(feature);
  }

  /**
   * Re-check the license, including a remote revocation poll if configured.
   * Call on an interval; cheap and safe to call often.
   */
  async refresh(): Promise<LicenseStatus> {
    if (this.config.revocationUrl) {
      try {
        const f = this.config.fetchImpl ?? fetch;
        const res = await f(this.config.revocationUrl, {
          headers: { accept: 'application/json' },
        });
        if (res.ok) {
          const doc = (await res.json()) as { disabled?: boolean; revoked?: string[] };
          this.remoteDisabled = doc.disabled === true;
          this.remoteRevokedIds = Array.isArray(doc.revoked) ? doc.revoked : [];
        }
      } catch {
        // Network failure must not silently unlock a revoked license, but it
        // also must not falsely revoke a good one — keep the last known remote
        // state and re-evaluate against it.
      }
    }
    this.cachedStatus = this.evaluate();
    return this.cachedStatus;
  }
}

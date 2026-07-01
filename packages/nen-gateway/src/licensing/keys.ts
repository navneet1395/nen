/**
 * The Nen license authority public key (ML-DSA-65, DER/SPKI, base64).
 *
 * Licenses are signed offline with the matching authority *secret* key, which
 * lives only in the Nen vendor vault — never in this repo. The Gateway ships
 * with the public key and verifies every license against it, so a license
 * cannot be forged or edited without invalidating the signature.
 *
 * Rotating this key is a breaking change: re-issue outstanding licenses under
 * the new authority key and publish a new Gateway version.
 */
export const NEN_LICENSE_AUTHORITY_PUBLIC_KEY_B64 =
  'MIIHsjALBglghkgBZQMEAxIDggehAPKACQgzD7SD' +
  // NOTE: this is a development placeholder authority key. Before the first
  // paid release, regenerate the authority keypair, keep the secret in the
  // vendor vault, and paste the full base64 public key here (~2632 chars).
  '';

/**
 * Domain-separation prefix bound into the signed license bytes, so a signature
 * minted for some other Nen artifact can never be replayed as a license.
 */
export const LICENSE_SIGNING_CONTEXT = 'nen/gateway license v1';

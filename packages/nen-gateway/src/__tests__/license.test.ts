import * as nen from '@withnen/core-crypto';
import { generateSigningKeypair } from '@withnen/seal';
import { verifyLicense, issueLicense } from '../licensing/license';
import { LicenseManager } from '../licensing/manager';

function authority() {
  const kp = generateSigningKeypair();
  return { kp, pkB64: nen.nen_to_base64(kp.publicKey) };
}

describe('verifyLicense', () => {
  test('a freshly-minted token is active', () => {
    const { kp, pkB64 } = authority();
    const token = issueLicense(
      { id: 'l1', sub: 'acme', plan: 'pro', features: ['proxy'] },
      kp.secretKey
    );
    const status = verifyLicense(token, { authorityPublicKeyB64: pkB64 });
    expect(status.active).toBe(true);
    expect(status.state).toBe('active');
    expect(status.claims?.sub).toBe('acme');
  });

  test('a missing token is not active', () => {
    expect(verifyLicense(undefined).active).toBe(false);
    expect(verifyLicense(undefined).state).toBe('missing');
  });

  test('a malformed token is invalid', () => {
    expect(verifyLicense('garbage').state).toBe('invalid');
    expect(verifyLicense('nen_lic_onlyclaims').state).toBe('invalid');
  });

  test('a token signed by the wrong authority fails signature verification', () => {
    const a = authority();
    const b = authority();
    const token = issueLicense({ id: 'l1', sub: 'x', plan: 'pro', features: [] }, a.kp.secretKey);
    const status = verifyLicense(token, { authorityPublicKeyB64: b.pkB64 });
    expect(status.active).toBe(false);
    expect(status.state).toBe('invalid');
  });

  test('a tampered claims section breaks the signature', () => {
    const { kp, pkB64 } = authority();
    const token = issueLicense(
      { id: 'l1', sub: 'acme', plan: 'pro', features: ['proxy'] },
      kp.secretKey
    );
    // flip a char in the claims segment
    const [prefixAndClaims, sig] = token.split('.');
    const tampered = prefixAndClaims.slice(0, -1) + (prefixAndClaims.slice(-1) === 'A' ? 'B' : 'A') + '.' + sig;
    const status = verifyLicense(tampered, { authorityPublicKeyB64: pkB64 });
    expect(status.active).toBe(false);
  });

  test('an expired token is rejected', () => {
    const { kp, pkB64 } = authority();
    const token = issueLicense(
      { id: 'l1', sub: 'acme', plan: 'pro', features: ['proxy'], exp: 1000 },
      kp.secretKey
    );
    const status = verifyLicense(token, { authorityPublicKeyB64: pkB64, nowSeconds: 2000 });
    expect(status.active).toBe(false);
    expect(status.state).toBe('expired');
  });

  test('offline revocation list disables a valid token', () => {
    const { kp, pkB64 } = authority();
    const token = issueLicense(
      { id: 'lic_bad', sub: 'acme', plan: 'pro', features: ['proxy'] },
      kp.secretKey
    );
    const status = verifyLicense(token, {
      authorityPublicKeyB64: pkB64,
      revokedIds: ['lic_bad'],
    });
    expect(status.state).toBe('revoked');
  });
});

describe('LicenseManager — enforcement + remote kill switch', () => {
  test('fail-closed blocks when no license is present', () => {
    const m = new LicenseManager({ enforcement: 'fail-closed' });
    expect(m.isServing()).toBe(false);
  });

  test('fail-open serves (with a warning status) when unlicensed', () => {
    const m = new LicenseManager({ enforcement: 'fail-open' });
    expect(m.isServing()).toBe(true);
    expect(m.status.active).toBe(false);
  });

  test('a valid license serves and exposes its features', () => {
    const { kp, pkB64 } = authority();
    const token = issueLicense(
      { id: 'l1', sub: 'acme', plan: 'pro', features: ['proxy', 'metrics'] },
      kp.secretKey
    );
    const m = new LicenseManager({ token, authorityPublicKeyB64: pkB64 });
    expect(m.isServing()).toBe(true);
    expect(m.hasFeature('proxy')).toBe(true);
    expect(m.hasFeature('sso')).toBe(false);
  });

  test('remote revocation disables a deployed license on refresh', async () => {
    const { kp, pkB64 } = authority();
    const token = issueLicense(
      { id: 'lic_remote', sub: 'acme', plan: 'pro', features: ['proxy'] },
      kp.secretKey
    );
    const fakeFetch = (async () =>
      new Response(JSON.stringify({ revoked: ['lic_remote'] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch;

    const m = new LicenseManager({
      token,
      authorityPublicKeyB64: pkB64,
      revocationUrl: 'https://license.withnen.com/revocations',
      fetchImpl: fakeFetch,
    });
    expect(m.isServing()).toBe(true); // active before refresh
    await m.refresh();
    expect(m.isServing()).toBe(false); // killed by remote revocation
    expect(m.status.state).toBe('revoked');
  });

  test('remote "disabled: true" kills every license on the deployment', async () => {
    const { kp, pkB64 } = authority();
    const token = issueLicense(
      { id: 'l1', sub: 'acme', plan: 'pro', features: ['proxy'] },
      kp.secretKey
    );
    const fakeFetch = (async () =>
      new Response(JSON.stringify({ disabled: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch;
    const m = new LicenseManager({
      token,
      authorityPublicKeyB64: pkB64,
      revocationUrl: 'https://license.withnen.com/revocations',
      fetchImpl: fakeFetch,
    });
    await m.refresh();
    expect(m.isServing()).toBe(false);
  });
});

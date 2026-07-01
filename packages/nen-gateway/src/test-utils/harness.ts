import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import * as nen from '@withnen/core-crypto';
import { generateSigningKeypair } from '@withnen/seal';
import { issueLicense, type LicenseClaims } from '../licensing/license';

type NodeListener = (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;

/** Start a real http.Server for a listener; returns base URL + closer. */
export async function startServer(
  listener: NodeListener
): Promise<{ url: string; server: Server; close: () => Promise<void> }> {
  const server = createServer(listener);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    server,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

/**
 * A plaintext upstream service the Gateway forwards to. It echoes back what it
 * received so tests can prove the decrypt → forward → re-encrypt round-trip.
 */
export async function startEchoUpstream() {
  return startServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
    const raw = Buffer.concat(chunks).toString('utf8');
    let body: unknown = null;
    if (raw) {
      try {
        body = JSON.parse(raw);
      } catch {
        body = raw;
      }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, method: req.method, path: req.url, echoed: body }));
  });
}

/** Mint a test license authority + a signed token, plus the authority pk (b64). */
export function makeTestLicense(overrides: Partial<LicenseClaims> = {}) {
  const authority = generateSigningKeypair();
  const authorityPublicKeyB64 = nen.nen_to_base64(authority.publicKey);
  const token = issueLicense(
    {
      id: overrides.id ?? 'lic_test_1',
      sub: overrides.sub ?? 'acme-corp',
      plan: overrides.plan ?? 'enterprise',
      features: overrides.features ?? ['proxy', 'metrics', 'audit', 'tls'],
      exp: overrides.exp,
      ...overrides,
    },
    authority.secretKey
  );
  return { token, authorityPublicKeyB64, authoritySecretKey: authority.secretKey };
}

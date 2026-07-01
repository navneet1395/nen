/**
 * The protected-request pipeline — the crypto proxy core.
 *
 * Mirrors `@withnen/server`'s `withNen` wrapper (verify → decrypt → handle →
 * encrypt), but the "handler" is an upstream forward, and every phase emits a
 * lifecycle event so metrics / logs / audit can observe it. The Gateway is an
 * endpoint: it decrypts inside your trust boundary, forwards plaintext to your
 * service over the trusted network, and re-encrypts the reply. Everything
 * between the client and this process stays post-quantum ciphertext.
 */
import {
  verifyRequest,
  decryptBody,
  encryptResponse,
  NenError,
  type Session,
} from '@withnen/server';
import type { ResolvedConfig } from './config';
import type { GatewayEventBus } from './observability/events';

export function createProxyHandler(config: ResolvedConfig, bus: GatewayEventBus) {
  return async function proxy(req: Request): Promise<Response> {
    const start = Date.now();
    const url = new URL(req.url);
    const method = req.method.toUpperCase();
    const path = url.pathname;
    const sessionId = req.headers.get('X-Nen-Session') ?? undefined;
    const nonceB64 = req.headers.get('X-Nen-Nonce');

    bus.emit({ type: 'request.received', method, path, sessionId });

    // ---- authenticate (all methods) ----
    let session: Session;
    try {
      if (!sessionId) throw new NenError('SESSION_HEADER_MISSING');
      session = await verifyRequest(
        sessionId,
        nonceB64,
        {
          method,
          url: req.url,
          timestamp: req.headers.get('X-Nen-Timestamp') || '',
          signature: req.headers.get('X-Nen-Signature') || '',
        },
        config.strict
      );
    } catch (err) {
      const e = NenError.from(err);
      bus.emit({ type: 'auth.failed', method, path, sessionId, code: e.code });
      return e.toResponse();
    }

    // ---- decrypt request body when present ----
    let decrypted: unknown = null;
    let hasBody = false;
    if (method !== 'GET' && method !== 'HEAD') {
      const raw = await req.text();
      if (raw && raw.length > 0) {
        try {
          const parsed = JSON.parse(raw) as { ct?: string };
          if (!parsed.ct) throw new NenError('WIRE_INVALID_PAYLOAD_FORMAT');
          const bytes = decryptBody(session, parsed.ct, nonceB64 as string);
          decrypted = JSON.parse(new TextDecoder().decode(bytes));
          hasBody = true;
        } catch (err) {
          const e = NenError.from(err);
          bus.emit({ type: 'decrypt.failed', method, path, sessionId, code: e.code });
          return e.toResponse();
        }
      }
    }

    // ---- forward to upstream over the trusted network ----
    let upstreamStatus = 502;
    let responseBytes: Uint8Array;
    try {
      const target = `${config.upstream}${path}${url.search}`;
      const headers = filterHeaders(req.headers, config.stripRequestHeaders);
      if (hasBody) headers.set('content-type', 'application/json');

      const upstream = await config.fetchImpl(target, {
        method,
        headers,
        body: hasBody ? JSON.stringify(decrypted) : undefined,
      });
      upstreamStatus = upstream.status;

      const text = await upstream.text();
      const result = safeJson(text);
      bus.emit({ type: 'request.forwarded', method, path, sessionId, status: upstreamStatus });
      responseBytes = new TextEncoder().encode(JSON.stringify(result));
    } catch (err) {
      // Upstream forwarding is a Gateway-specific failure mode the base protocol
      // never had; until a dedicated ISO-90xx code is added to the catalog it
      // surfaces as INTERNAL (ISO-9000).
      void err;
      const e = new NenError('INTERNAL');
      bus.emit({ type: 'request.rejected', method, path, sessionId, code: e.code, detail: 'upstream unreachable' });
      return e.toResponse();
    }

    // ---- encrypt the response back to the client ----
    const encrypted = encryptResponse(session, responseBytes);
    const bodyString = JSON.stringify(encrypted);
    const durationMs = Date.now() - start;
    bus.emit({
      type: 'request.completed',
      method,
      path,
      sessionId,
      status: upstreamStatus,
      durationMs,
    });

    if (method === 'HEAD') {
      return new Response(null, {
        status: upstreamStatus,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': String(new TextEncoder().encode(bodyString).length),
        },
      });
    }

    return new Response(bodyString, {
      status: upstreamStatus,
      headers: { 'Content-Type': 'application/json' },
    });
  };
}

function filterHeaders(source: Headers, strip: string[]): Headers {
  const out = new Headers();
  const stripSet = new Set(strip);
  source.forEach((value, key) => {
    if (!stripSet.has(key.toLowerCase())) out.set(key, value);
  });
  return out;
}

function safeJson(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    // Upstream returned non-JSON (HTML error page, plain text). Preserve it as a
    // string so the client still receives *something* it can decrypt.
    return text;
  }
}

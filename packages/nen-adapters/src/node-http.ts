import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * Converts between Node's `http.IncomingMessage`/`ServerResponse` and the
 * Fetch `Request`/`Response` that `@withnen/server`'s handlers speak natively
 * (they're framework-agnostic Web handlers — Next.js Route Handlers already
 * use them directly). This is the one primitive every framework adapter in
 * this package builds on.
 *
 * No dependency on Express or Fastify: both expose the underlying Node
 * request/response (`req`/`res` in Express, `request.raw`/`reply.raw` in
 * Fastify), so a single Node-level adapter covers both.
 */

/** A Fetch-style handler — what `withNen()` and every `handle*` export return/accept. */
export type FetchHandler = (req: Request) => Promise<Response> | Response;

/** A Node-style handler — what Express/Fastify expect to call with (req, res). */
export type NodeHandler = (req: IncomingMessage, res: ServerResponse) => Promise<void>;

/**
 * Wrap any Fetch `Request -> Response` handler (e.g. `withNen(handler)`,
 * `handleHandshake`, `handleRotate`, …) as a plain Node `(req, res)` handler.
 */
export function toNodeHandler(fetchHandler: FetchHandler): NodeHandler {
  return async (req, res) => {
    const fetchReq = await nodeRequestToFetch(req);
    const fetchRes = await fetchHandler(fetchReq);
    await writeFetchResponse(fetchRes, res);
  };
}

async function nodeRequestToFetch(req: IncomingMessage & { body?: unknown }): Promise<Request> {
  const proto = firstHeader(req.headers['x-forwarded-proto']) || 'http';
  const host = firstHeader(req.headers.host) || 'localhost';
  const url = new URL(req.url || '/', `${proto}://${host}`);

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    headers.set(key, Array.isArray(value) ? value.join(', ') : value);
  }

  const method = (req.method || 'GET').toUpperCase();
  const init: RequestInit = { method, headers };

  if (method !== 'GET' && method !== 'HEAD') {
    const body = await readBody(req);
    if (body !== undefined) init.body = body;
  }

  return new Request(url, init);
}

/**
 * Reads the request body as text. If an upstream middleware already parsed it
 * (Express's `express.json()`, Fastify's default JSON parser) the raw stream
 * is already consumed and the parsed value sits on `req.body` — re-serialize
 * it, which round-trips safely for Nen's flat `{ ct }` wire bodies. Otherwise
 * the stream hasn't been touched yet; read it directly.
 */
async function readBody(req: IncomingMessage & { body?: unknown }): Promise<string | undefined> {
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
    if (typeof req.body === 'string') return req.body;
    return JSON.stringify(req.body);
  }
  if (req.readableEnded) return undefined;

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  if (chunks.length === 0) return undefined;
  return Buffer.concat(chunks).toString('utf8');
}

async function writeFetchResponse(fetchRes: Response, res: ServerResponse): Promise<void> {
  const headers: Record<string, string> = {};
  fetchRes.headers.forEach((value, key) => {
    headers[key] = value;
  });
  res.writeHead(fetchRes.status, headers);

  if (fetchRes.body === null) {
    res.end();
    return;
  }
  const buf = Buffer.from(await fetchRes.arrayBuffer());
  res.end(buf);
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * Fetch `Request`/`Response` <-> Node `IncomingMessage`/`ServerResponse`.
 * The same primitive `@withnen/adapters` uses — inlined here so the Gateway's
 * `.nodeHandler` works in Express / Fastify / `node:http` with zero extra deps.
 * When the standalone-process phase lands, it wraps this directly.
 */
export type FetchHandler = (req: Request) => Promise<Response> | Response;
export type NodeHandler = (req: IncomingMessage, res: ServerResponse) => Promise<void>;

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

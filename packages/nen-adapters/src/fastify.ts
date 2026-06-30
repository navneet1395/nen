import {
  handleHandshake,
  handleTerminate,
  handleStatus,
  handleRotate,
  handleRekey,
  withNen,
} from '@withnen/server';
import { toNodeHandler, type FetchHandler } from './node-http';

/**
 * Fastify adapter. No dependency on the `fastify` package — structural types
 * only, so it works across Fastify 4/5 without pinning a version.
 *
 * Fastify owns the response lifecycle by default (it serializes whatever the
 * route handler returns), so every route here calls `reply.hijack()` first
 * and writes to the raw Node response itself via `toNodeHandler`.
 */

interface FastifyLikeInstance {
  post(path: string, handler: FastifyLikeHandler): unknown;
  get(path: string, handler: FastifyLikeHandler): unknown;
}
interface FastifyLikeRequest {
  raw: import('node:http').IncomingMessage;
}
interface FastifyLikeReply {
  raw: import('node:http').ServerResponse;
  hijack(): void;
}
type FastifyLikeHandler = (req: FastifyLikeRequest, reply: FastifyLikeReply) => Promise<void>;

function asFastifyHandler(fetchHandler: FetchHandler): FastifyLikeHandler {
  const nodeHandler = toNodeHandler(fetchHandler);
  return async (request, reply) => {
    reply.hijack();
    await nodeHandler(request.raw, reply.raw);
  };
}

/**
 * Wrap a Nen-protected endpoint handler as a Fastify route handler:
 *
 *   fastify.post('/orders', nenFastify(async (req, body) => {
 *     return { ok: true, body };
 *   }));
 */
export function nenFastify(
  handler: (req: Request, body: any) => Promise<any> | any,
  options: { strict?: boolean } = {}
): FastifyLikeHandler {
  return asFastifyHandler(withNen(handler, options));
}

/**
 * Register the four/five Nen session routes on a Fastify instance, matching
 * the Next.js `/api/nen/[action]` route handler:
 *
 *   registerNenFastifyRoutes(fastify);                 // -> /api/nen/*
 *   registerNenFastifyRoutes(fastify, '/auth/nen');     // custom base path
 */
export function registerNenFastifyRoutes(fastify: FastifyLikeInstance, basePath = '/api/nen'): void {
  fastify.post(`${basePath}/handshake`, asFastifyHandler(handleHandshake));
  fastify.post(`${basePath}/rotate`, asFastifyHandler(handleRotate));
  fastify.post(`${basePath}/terminate`, asFastifyHandler(handleTerminate));
  fastify.post(`${basePath}/rekey`, asFastifyHandler(handleRekey));
  fastify.get(`${basePath}/status`, asFastifyHandler(handleStatus));
}

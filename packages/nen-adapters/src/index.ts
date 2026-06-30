/**
 * @withnen/adapters — bring Nen to backends that aren't Next.js.
 *
 * `@withnen/server`'s handlers (`withNen`, `handleHandshake`, `handleRotate`,
 * `handleTerminate`, `handleRekey`, `handleStatus`) already speak the Fetch
 * `Request -> Response` interface — Next.js Route Handlers use them directly.
 * This package adapts that interface to Node-style frameworks. Import the
 * framework you need from a subpath:
 *
 *   import { nenExpress, mountNenExpressRoutes } from '@withnen/adapters/express';
 *   import { nenFastify, registerNenFastifyRoutes } from '@withnen/adapters/fastify';
 *
 * `toNodeHandler` (this entry point) is the shared primitive both build on —
 * use it directly if you're on plain `node:http` or another framework whose
 * request/response are Node's `IncomingMessage`/`ServerResponse`.
 */
export { toNodeHandler } from './node-http';
export type { FetchHandler, NodeHandler } from './node-http';

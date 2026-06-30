import {
  handleHandshake,
  handleTerminate,
  handleStatus,
  handleRotate,
  handleRekey,
  withNen,
} from '@withnen/server';
import { toNodeHandler } from './node-http';

/**
 * Express adapter. No dependency on the `express` package — Express's
 * `(req, res, next)` handlers accept a Node `IncomingMessage`/`ServerResponse`
 * underneath, so the structural types below are intentionally minimal (works
 * with any Express 4/5 app without pinning a version).
 */

interface ExpressLikeApp {
  post(path: string, handler: ExpressLikeHandler): unknown;
  get(path: string, handler: ExpressLikeHandler): unknown;
}
type ExpressLikeHandler = (req: any, res: any, next?: (err?: unknown) => void) => void;

/**
 * Wrap a Nen-protected endpoint handler as Express middleware:
 *
 *   app.post('/api/orders', nenExpress(async (req, body) => {
 *     return { ok: true, body };
 *   }));
 *
 * Mount it AFTER any body-parsing middleware is fine — if `express.json()`
 * already parsed the body, the adapter re-serializes it; if nothing parsed it
 * yet, the adapter reads the raw stream itself. Either way works.
 */
export function nenExpress(
  handler: (req: Request, body: any) => Promise<any> | any,
  options: { strict?: boolean } = {}
): ExpressLikeHandler {
  const wrapped = toNodeHandler(withNen(handler, options));
  return (req, res, next) => {
    wrapped(req, res).catch((err) => (next ? next(err) : (() => { throw err; })()));
  };
}

/**
 * Mount the four/five Nen session routes on an Express app, matching the
 * Next.js `/api/nen/[action]` route handler:
 *
 *   mountNenExpressRoutes(app);                  // -> POST/GET /api/nen/*
 *   mountNenExpressRoutes(app, '/auth/nen');      // custom base path
 */
export function mountNenExpressRoutes(app: ExpressLikeApp, basePath = '/api/nen'): void {
  const post = (suffix: string, fetchHandler: (req: Request) => Promise<Response>) => {
    const wrapped = toNodeHandler(fetchHandler);
    app.post(`${basePath}${suffix}`, (req, res, next) => {
      wrapped(req, res).catch((err) => (next ? next(err) : (() => { throw err; })()));
    });
  };

  post('/handshake', handleHandshake);
  post('/rotate', handleRotate);
  post('/terminate', handleTerminate);
  post('/rekey', handleRekey);

  const statusHandler = toNodeHandler(handleStatus);
  app.get(`${basePath}/status`, (req, res, next) => {
    statusHandler(req, res).catch((err) => (next ? next(err) : (() => { throw err; })()));
  });
}

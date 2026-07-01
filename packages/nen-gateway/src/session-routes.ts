/**
 * The Nen session routes, mounted at `basePath` (default `/api/nen`), matching
 * the Next.js `/api/nen/[action]` route and the framework adapters. These are
 * the same `@withnen/server` handlers — the Gateway just wraps them to emit a
 * lifecycle event on success so metrics and the audit log see every handshake,
 * rotate, rekey, and terminate.
 */
import {
  handleHandshake,
  handleRotate,
  handleTerminate,
  handleRekey,
  handleStatus,
} from '@withnen/server';
import type { GatewayEventBus, GatewayEventType } from './observability/events';

type FetchHandler = (req: Request) => Promise<Response> | Response;

interface Route {
  method: string;
  suffix: string;
  handler: FetchHandler;
  event?: GatewayEventType;
}

/**
 * Returns a matcher: given a request, it handles a session route and returns the
 * Response, or returns `null` if the request isn't a session route (so the
 * caller falls through to the proxy).
 */
export function createSessionRouter(basePath: string, bus: GatewayEventBus) {
  const routes: Route[] = [
    { method: 'POST', suffix: '/handshake', handler: handleHandshake, event: 'handshake' },
    { method: 'POST', suffix: '/rotate', handler: handleRotate, event: 'rotate' },
    { method: 'POST', suffix: '/terminate', handler: handleTerminate, event: 'terminate' },
    { method: 'POST', suffix: '/rekey', handler: handleRekey, event: 'rekey' },
    { method: 'GET', suffix: '/status', handler: handleStatus },
  ];

  return async function handleSessionRoute(req: Request): Promise<Response | null> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith(basePath)) return null;
    const suffix = url.pathname.slice(basePath.length);
    const method = req.method.toUpperCase();

    const route = routes.find((r) => r.method === method && r.suffix === suffix);
    if (!route) return null;

    const res = await route.handler(req);

    if (route.event && res.status >= 200 && res.status < 300) {
      const sessionId = await extractSessionId(res, route.event);
      bus.emit({
        type: route.event,
        method,
        path: url.pathname,
        sessionId,
        status: res.status,
        pq: route.event === 'handshake' ? await negotiatedPq(res) : undefined,
      });
    }

    return res;
  };
}

/** Best-effort read of the new/affected session id from a handler response. */
async function extractSessionId(res: Response, event: GatewayEventType): Promise<string | undefined> {
  if (event !== 'handshake' && event !== 'rotate') return undefined;
  try {
    const body = (await res.clone().json()) as { sid?: string };
    return body.sid;
  } catch {
    return undefined;
  }
}

/** Hybrid handshakes include the server's X25519 key; its presence => PQ+classical. */
async function negotiatedPq(res: Response): Promise<boolean> {
  try {
    const body = (await res.clone().json()) as { pk_x_server?: string };
    return typeof body.pk_x_server === 'string' && body.pk_x_server.length > 0;
  } catch {
    return false;
  }
}

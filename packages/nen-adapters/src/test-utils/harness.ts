import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

type NodeListener = (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;

/** Minimal Express-app stand-in: collects routes, dispatches by method+path. */
export class FakeExpressApp {
  private routes: Array<{ method: string; path: string; handler: any }> = [];
  post(path: string, handler: any) {
    this.routes.push({ method: 'POST', path, handler });
  }
  get(path: string, handler: any) {
    this.routes.push({ method: 'GET', path, handler });
  }
  listener(): NodeListener {
    return (req, res) => {
      const url = new URL(req.url || '/', 'http://localhost');
      const route = this.routes.find(
        (r) => r.method === (req.method || '').toUpperCase() && r.path === url.pathname
      );
      if (!route) {
        res.writeHead(404);
        res.end();
        return;
      }
      route.handler(req, res, (err?: unknown) => {
        if (err) {
          res.writeHead(500);
          res.end();
        }
      });
    };
  }
}

/** Minimal Fastify-instance stand-in: same idea, `(request, reply)` shape. */
export class FakeFastifyInstance {
  private routes: Array<{ method: string; path: string; handler: any }> = [];
  post(path: string, handler: any) {
    this.routes.push({ method: 'POST', path, handler });
  }
  get(path: string, handler: any) {
    this.routes.push({ method: 'GET', path, handler });
  }
  listener(): NodeListener {
    return async (req, res) => {
      const url = new URL(req.url || '/', 'http://localhost');
      const route = this.routes.find(
        (r) => r.method === (req.method || '').toUpperCase() && r.path === url.pathname
      );
      if (!route) {
        res.writeHead(404);
        res.end();
        return;
      }
      await route.handler({ raw: req }, { raw: res, hijack() {} });
    };
  }
}

/** Starts a real http.Server for the given listener; returns its base URL + a closer. */
export async function startServer(listener: NodeListener): Promise<{ url: string; server: Server; close: () => Promise<void> }> {
  const server = createServer(listener);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    server,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

import { toNodeHandler } from '../node-http';
import { startServer } from '../test-utils/harness';

describe('toNodeHandler — the shared Fetch <-> Node primitive', () => {
  test('forwards method, URL (incl. query), headers, and body to the Fetch handler; writes back the Response', async () => {
    const fetchHandler = async (req: Request) => {
      const url = new URL(req.url);
      const body = req.method === 'POST' ? await req.text() : null;
      return new Response(
        JSON.stringify({
          method: req.method,
          path: url.pathname,
          query: url.searchParams.get('q'),
          header: req.headers.get('x-custom'),
          body,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const { url, close } = await startServer(toNodeHandler(fetchHandler));
    try {
      const res = await fetch(`${url}/things?q=42`, {
        method: 'POST',
        headers: { 'X-Custom': 'hi', 'Content-Type': 'application/json' },
        body: JSON.stringify({ a: 1 }),
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({
        method: 'POST',
        path: '/things',
        query: '42',
        header: 'hi',
        body: JSON.stringify({ a: 1 }),
      });
    } finally {
      await close();
    }
  });

  test('a non-2xx Fetch Response status and headers are preserved', async () => {
    const fetchHandler = async () =>
      new Response(JSON.stringify({ error: { code: 'ISO-9999' } }), {
        status: 418,
        headers: { 'Content-Type': 'application/json', 'X-Teapot': 'true' },
      });

    const { url, close } = await startServer(toNodeHandler(fetchHandler));
    try {
      const res = await fetch(url);
      expect(res.status).toBe(418);
      expect(res.headers.get('x-teapot')).toBe('true');
      expect(await res.json()).toEqual({ error: { code: 'ISO-9999' } });
    } finally {
      await close();
    }
  });

  test('a null-body Response (e.g. HEAD) ends the Node response with no body', async () => {
    const fetchHandler = async () => new Response(null, { status: 200 });
    const { url, close } = await startServer(toNodeHandler(fetchHandler));
    try {
      const res = await fetch(url, { method: 'HEAD' });
      expect(res.status).toBe(200);
      expect(await res.text()).toBe('');
    } finally {
      await close();
    }
  });
});

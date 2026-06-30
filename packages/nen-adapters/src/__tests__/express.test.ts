import { NenClient } from '@withnen/client';
import { setSessionStore, InMemorySessionStore } from '@withnen/server';
import { mountNenExpressRoutes, nenExpress } from '../express';
import { FakeExpressApp, startServer } from '../test-utils/harness';

describe('Express adapter — end to end', () => {
  let close: () => Promise<void>;
  let baseUrl: string;

  beforeAll(async () => {
    setSessionStore(new InMemorySessionStore());
    const app = new FakeExpressApp();
    mountNenExpressRoutes(app); // -> /api/nen/*
    app.post(
      '/api/data',
      nenExpress(async (_req, body) => ({ echoed: body }))
    );
    app.get(
      '/api/ping',
      nenExpress(async () => ({ pong: true }))
    );
    const started = await startServer(app.listener());
    baseUrl = started.url;
    close = started.close;
  });

  afterAll(async () => {
    await close();
  });

  test('handshake + encrypted POST round-trips through real V3 crypto', async () => {
    const client = new NenClient(baseUrl);
    await client.handshake();
    const res = await client.nenFetch('/api/data', {
      method: 'POST',
      body: JSON.stringify({ hello: 'world' }),
    });
    expect(res).toEqual({ echoed: { hello: 'world' } });
  });

  test('bodyless GET is authenticated via the per-request nonce', async () => {
    const client = new NenClient(baseUrl);
    await client.handshake();
    const res = await client.nenFetch('/api/ping');
    expect(res).toEqual({ pong: true });
  });

  test('an unauthenticated request to a protected route is rejected', async () => {
    const res = await fetch(`${baseUrl}/api/data`, {
      method: 'POST',
      headers: { 'X-Nen-Session': 'not-a-real-session' },
      body: JSON.stringify({ ct: 'AAAA' }),
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});

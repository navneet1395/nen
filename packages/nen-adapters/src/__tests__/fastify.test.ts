import { NenClient } from '@withnen/client';
import { setSessionStore, InMemorySessionStore } from '@withnen/server';
import { registerNenFastifyRoutes, nenFastify } from '../fastify';
import { FakeFastifyInstance, startServer } from '../test-utils/harness';

describe('Fastify adapter — end to end', () => {
  let close: () => Promise<void>;
  let baseUrl: string;

  beforeAll(async () => {
    setSessionStore(new InMemorySessionStore());
    const fastify = new FakeFastifyInstance();
    registerNenFastifyRoutes(fastify); // -> /api/nen/*
    fastify.post(
      '/api/data',
      nenFastify(async (_req, body) => ({ echoed: body }))
    );
    const started = await startServer(fastify.listener());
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
      body: JSON.stringify({ amount: 4200 }),
    });
    expect(res).toEqual({ echoed: { amount: 4200 } });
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

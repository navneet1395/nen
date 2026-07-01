import { NenClient } from '@withnen/client';
import { setSessionStore, InMemorySessionStore } from '@withnen/server';
import { createNenGateway, type NenGateway } from '../gateway';
import { startServer, startEchoUpstream, makeTestLicense } from '../test-utils/harness';

describe('Nen Gateway — end to end (crypto proxy + observability + compliance + licensing)', () => {
  let upstreamClose: () => Promise<void>;
  let gatewayClose: () => Promise<void>;
  let gateway: NenGateway;
  let gatewayUrl: string;

  beforeAll(async () => {
    setSessionStore(new InMemorySessionStore());

    const upstream = await startEchoUpstream();
    upstreamClose = upstream.close;

    const { token, authorityPublicKeyB64 } = makeTestLicense();
    gateway = createNenGateway({
      upstream: upstream.url,
      license: token,
      licenseAuthorityPublicKeyB64: authorityPublicKeyB64,
      // keep the test output clean
      observability: { logging: false },
    });

    const started = await startServer(gateway.nodeHandler);
    gatewayUrl = started.url;
    gatewayClose = started.close;
  });

  afterAll(async () => {
    gateway.close();
    await gatewayClose();
    await upstreamClose();
  });

  test('handshake + encrypted POST is decrypted, forwarded, and re-encrypted', async () => {
    const client = new NenClient(gatewayUrl);
    await client.handshake();
    const res = await client.nenFetch('/api/data', {
      method: 'POST',
      body: JSON.stringify({ hello: 'world' }),
    });
    // upstream echoes what the Gateway forwarded (the decrypted body)
    expect(res).toMatchObject({ ok: true, echoed: { hello: 'world' } });
  });

  test('bodyless GET is authenticated and proxied', async () => {
    const client = new NenClient(gatewayUrl);
    await client.handshake();
    const res = await client.nenFetch('/api/ping');
    expect(res).toMatchObject({ ok: true, method: 'GET', path: '/api/ping' });
  });

  test('metrics reflect the traffic that flowed', () => {
    const snap = gateway.metrics!.snapshot();
    expect(snap.handshakes).toBeGreaterThanOrEqual(2);
    expect(snap.requestsCompleted).toBeGreaterThanOrEqual(2);
    const prom = gateway.metrics!.toPrometheus();
    expect(prom).toContain('nen_gateway_handshakes_total');
    expect(prom).toContain('nen_gateway_requests_completed_total');
  });

  test('the audit log is hash-chained, intact, and exports evidence', () => {
    const evidence = gateway.audit!.export();
    expect(evidence.recordCount).toBeGreaterThan(0);
    expect(evidence.integrity.valid).toBe(true);
    expect(evidence.summary.handshake).toBeGreaterThanOrEqual(2);
    // control mappings are populated once handshakes are present
    expect(evidence.controls.some((c) => c.framework === 'SOC2')).toBe(true);
  });

  test('GET /metrics is served ungated as Prometheus text', async () => {
    const res = await fetch(`${gatewayUrl}/metrics`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/plain');
    const text = await res.text();
    expect(text).toContain('nen_gateway_requests_completed_total');
  });

  test('GET /healthz reports license state', async () => {
    const res = await fetch(`${gatewayUrl}/healthz`);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.license.active).toBe(true);
  });

  test('a forged session is rejected before it reaches upstream', async () => {
    const res = await fetch(`${gatewayUrl}/api/data`, {
      method: 'POST',
      headers: { 'X-Nen-Session': 'not-a-real-session', 'X-Nen-Nonce': 'AAAA' },
      body: JSON.stringify({ ct: 'AAAA' }),
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});

describe('Nen Gateway — the license kill switch (fail-closed)', () => {
  let close: () => Promise<void>;
  let url: string;
  let gateway: NenGateway;

  beforeAll(async () => {
    setSessionStore(new InMemorySessionStore());
    const upstream = await startEchoUpstream();
    // No license configured → fail-closed by default.
    gateway = createNenGateway({
      upstream: upstream.url,
      observability: { logging: false },
    });
    const started = await startServer(gateway.nodeHandler);
    url = started.url;
    close = async () => {
      gateway.close();
      await started.close();
      await upstream.close();
    };
  });

  afterAll(async () => {
    await close();
  });

  test('the data plane is blocked with 402 when unlicensed', async () => {
    const res = await fetch(`${url}/api/nen/handshake`, { method: 'POST', body: '{}' });
    expect(res.status).toBe(402);
    const body = await res.json();
    expect(body.error.code).toBe('NEN-GATEWAY-LICENSE');
  });

  test('the control plane stays visible so the kill switch is observable', async () => {
    const res = await fetch(`${url}/healthz`);
    const body = await res.json();
    expect(body.status).toBe('blocked');
    expect(body.license.active).toBe(false);
  });
});

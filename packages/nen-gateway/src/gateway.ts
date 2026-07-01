/**
 * createNenGateway — assembles the four layers into one embeddable pipeline.
 *
 * Request flow (the "everything in one place" story):
 *
 *   request
 *     ├─ control plane?  (GET /metrics, GET /healthz)  → served, ungated
 *     ├─ license gate    (fail-closed kill switch)      → 402 if inactive
 *     ├─ session route?  (/api/nen/*)                   → handshake/rotate/…
 *     └─ else            → crypto proxy → upstream → re-encrypt
 *
 * Observability (metrics + logs) and compliance (audit log) subscribe to the
 * event bus, so they see every step without sitting in the hot path. Licensing
 * wraps the whole data plane; the control plane stays visible so operators can
 * observe the kill switch even while it's engaged.
 */
import { resolveConfig, type GatewayConfig } from './config';
import { GatewayEventBus } from './observability/events';
import { Metrics } from './observability/metrics';
import { Logger } from './observability/logger';
import { AuditLog } from './compliance/audit-log';
import { LicenseManager } from './licensing/manager';
import { createSessionRouter } from './session-routes';
import { createProxyHandler } from './proxy';
import { toNodeHandler, type NodeHandler } from './node-http';

export interface NenGateway {
  /** The whole Gateway as a framework-agnostic Fetch handler. */
  fetch: (req: Request) => Promise<Response>;
  /** The same pipeline as a Node `(req, res)` handler (Express/Fastify/node:http). */
  nodeHandler: NodeHandler;
  /** Event bus — subscribe to add exporters (OpenTelemetry, custom sinks). */
  events: GatewayEventBus;
  /** License state + refresh (remote revocation poll). */
  license: LicenseManager;
  /** Prometheus metrics (undefined if disabled). */
  metrics?: Metrics;
  /** Tamper-evident audit log (undefined if disabled). */
  audit?: AuditLog;
  /** Re-check the license, polling remote revocation if configured. */
  refreshLicense: () => Promise<void>;
  /** Detach all observability/compliance listeners. */
  close: () => void;
}

const METRICS_PATH = '/metrics';
const HEALTH_PATH = '/healthz';

export function createNenGateway(config: GatewayConfig): NenGateway {
  const resolved = resolveConfig(config);
  const bus = new GatewayEventBus();
  const teardown: Array<() => void> = [];

  const license = new LicenseManager({
    token: config.license,
    enforcement: config.enforcement,
    authorityPublicKeyB64: config.licenseAuthorityPublicKeyB64,
    revokedIds: config.revokedLicenseIds,
    revocationUrl: config.revocationUrl,
    fetchImpl: config.fetchImpl,
  });

  let metrics: Metrics | undefined;
  if (resolved.metricsEnabled) {
    metrics = new Metrics();
    teardown.push(metrics.attach(bus));
  }

  if (resolved.loggingEnabled) {
    const logger = new Logger({
      sink: resolved.logSink,
      service: resolved.service,
      enabled: true,
    });
    teardown.push(logger.attach(bus));
  }

  let audit: AuditLog | undefined;
  if (resolved.auditEnabled) {
    audit = new AuditLog({ sink: resolved.auditSink, maxRecords: resolved.auditMaxRecords });
    teardown.push(audit.attach(bus));
  }

  const sessionRouter = createSessionRouter(resolved.basePath, bus);
  const proxy = createProxyHandler(resolved, bus);

  const fetchHandler = async (req: Request): Promise<Response> => {
    const url = new URL(req.url);
    const method = req.method.toUpperCase();

    // ---- control plane (ungated, so the kill switch stays observable) ----
    if (method === 'GET' && url.pathname === METRICS_PATH) {
      if (!metrics) return new Response('metrics disabled\n', { status: 404 });
      return new Response(metrics.toPrometheus(), {
        status: 200,
        headers: { 'Content-Type': 'text/plain; version=0.0.4' },
      });
    }
    if (method === 'GET' && url.pathname === HEALTH_PATH) {
      const s = license.status;
      return Response.json({
        status: license.isServing() ? 'ok' : 'blocked',
        license: { active: s.active, state: s.state },
        service: resolved.service,
      });
    }

    // ---- license gate (the kill switch) ----
    if (!license.isServing()) {
      bus.emit({
        type: 'license.blocked',
        method,
        path: url.pathname,
        detail: license.status.reason,
      });
      return licenseBlockedResponse(license.status.state, license.status.reason);
    }

    // ---- session routes ----
    const sessionResponse = await sessionRouter(req);
    if (sessionResponse) return sessionResponse;

    // ---- protected proxy ----
    return proxy(req);
  };

  return {
    fetch: fetchHandler,
    nodeHandler: toNodeHandler(fetchHandler),
    events: bus,
    license,
    metrics,
    audit,
    refreshLicense: async () => {
      await license.refresh();
      bus.emit({ type: 'license.refreshed', detail: license.status.state });
    },
    close: () => {
      for (const off of teardown) off();
      teardown.length = 0;
    },
  };
}

function licenseBlockedResponse(state: string, reason: string): Response {
  // Control-plane error, not the wire protocol — a clearly-namespaced code, not
  // an ISO-xxxx one. 402 for a missing/expired license, 403 once revoked.
  const status = state === 'revoked' ? 403 : 402;
  return new Response(
    JSON.stringify({ error: { code: 'NEN-GATEWAY-LICENSE', state, message: reason } }),
    { status, headers: { 'Content-Type': 'application/json' } }
  );
}

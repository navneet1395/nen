/**
 * @withnen/gateway — the Nen Gateway.
 *
 * A server-side confidentiality boundary for your API. One embeddable pipeline
 * gives you, at a single control point you own:
 *
 *   - Cryptography — terminates the Nen session: post-quantum handshake,
 *     per-request auth/replay defense, payload decrypt/encrypt.
 *   - Traffic — forwards the decrypted request to your upstream over the trusted
 *     network and re-encrypts the reply. Your backend needs no SDK.
 *   - Observability — Prometheus metrics, structured logs, an event bus for OTel.
 *   - Compliance — a tamper-evident, hash-chained audit log + evidence export.
 *
 * It is library-first: `createNenGateway(config)` returns a Fetch handler (and a
 * Node handler) you mount today; the standalone-process/Docker wrapper is a
 * later phase built on the exact same object. Paid + license-gated.
 *
 * Honest boundary: the Gateway IS an endpoint — it holds plaintext by design,
 * which is precisely why it's the right place to observe and audit. Everything
 * BETWEEN the client and the Gateway stays post-quantum ciphertext. It runs
 * with TLS (additive), it is not a TLS replacement.
 */

export { createNenGateway } from './gateway';
export type { NenGateway } from './gateway';

export type { GatewayConfig } from './config';

// Licensing (verify a token, or mint one vendor-side).
export { verifyLicense, issueLicense } from './licensing/license';
export type {
  LicenseClaims,
  LicenseFeature,
  LicenseStatus,
  LicenseState,
} from './licensing/license';
export { LicenseManager } from './licensing/manager';
export type { EnforcementMode, LicenseManagerConfig } from './licensing/manager';

// Observability primitives (for custom exporters).
export { GatewayEventBus } from './observability/events';
export type {
  GatewayEvent,
  GatewayEventType,
  GatewayEventListener,
} from './observability/events';
export { Metrics } from './observability/metrics';
export { Logger } from './observability/logger';
export type { LogSink } from './observability/logger';

// Compliance.
export { AuditLog } from './compliance/audit-log';
export type { AuditRecord, EvidenceExport } from './compliance/audit-log';

// Node bridge (mount in Express/Fastify/node:http).
export { toNodeHandler } from './node-http';
export type { NodeHandler, FetchHandler } from './node-http';

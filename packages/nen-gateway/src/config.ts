import type { EnforcementMode } from './licensing/manager';
import type { LogSink } from './observability/logger';
import type { AuditSink } from './compliance/audit-log';

/**
 * Everything the Gateway needs. Only `upstream` and (for a paid deployment) a
 * `license` are required; every other field has a sensible default so a minimal
 * config is two lines.
 */
export interface GatewayConfig {
  /**
   * Base URL of the service the Gateway protects. Decrypted requests are
   * forwarded here over your trusted network; the plaintext response is
   * re-encrypted back to the client. e.g. `http://127.0.0.1:8080`.
   */
  upstream: string;

  // --- licensing ---------------------------------------------------------
  /** The Nen license token (paid). Absent/invalid → the kill switch engages. */
  license?: string | null;
  /** `fail-closed` (default) blocks traffic when unlicensed; `fail-open` warns. */
  enforcement?: EnforcementMode;
  /** Override the embedded license authority key (tests / self-hosted authority). */
  licenseAuthorityPublicKeyB64?: string;
  /** Statically-known revoked license ids. */
  revokedLicenseIds?: string[];
  /** URL of a revocation document Nen controls, polled on refresh. */
  revocationUrl?: string;

  // --- crypto / routing --------------------------------------------------
  /** Base path for the Nen session routes. Default `/api/nen`. */
  basePath?: string;
  /** Mandatory per-request HMAC (NEN-PROTOCOL-V2). Default true. Legacy-only false. */
  strict?: boolean;
  /** Request header names to strip before forwarding upstream (case-insensitive). */
  stripRequestHeaders?: string[];

  // --- observability -----------------------------------------------------
  observability?: {
    /** Collect Prometheus metrics. Default true. */
    metrics?: boolean;
    /** Emit structured JSON logs. Default true. */
    logging?: boolean;
    /** Where log lines go. Default console.log. */
    logSink?: LogSink;
    /** Service name stamped on logs/metrics. Default `nen-gateway`. */
    service?: string;
  };

  // --- compliance --------------------------------------------------------
  audit?: {
    /** Maintain the tamper-evident audit log. Default true. */
    enabled?: boolean;
    /** Append each record to an external sink (file/DB/SIEM). */
    sink?: AuditSink;
    /** Cap in-memory records (0 = unbounded). Default 10000. */
    maxRecords?: number;
  };

  // --- injection (tests) -------------------------------------------------
  /** Replace fetch for upstream + revocation calls (tests). Default global fetch. */
  fetchImpl?: typeof fetch;
}

/** Internal, fully-defaulted view of the config. */
export interface ResolvedConfig {
  upstream: string;
  basePath: string;
  strict: boolean;
  stripRequestHeaders: string[];
  metricsEnabled: boolean;
  loggingEnabled: boolean;
  logSink?: LogSink;
  service: string;
  auditEnabled: boolean;
  auditSink?: AuditSink;
  auditMaxRecords: number;
  fetchImpl: typeof fetch;
}

/** Hop-by-hop headers that must never be forwarded, plus Nen's own transport headers. */
const ALWAYS_STRIP = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
  'x-nen-session',
  'x-nen-nonce',
  'x-nen-timestamp',
  'x-nen-signature',
];

export function resolveConfig(config: GatewayConfig): ResolvedConfig {
  if (!config.upstream) {
    throw new Error('nen/gateway: `upstream` is required');
  }
  const obs = config.observability ?? {};
  const audit = config.audit ?? {};
  return {
    upstream: config.upstream.replace(/\/$/, ''),
    basePath: config.basePath ?? '/api/nen',
    strict: config.strict ?? true,
    stripRequestHeaders: [
      ...ALWAYS_STRIP,
      ...(config.stripRequestHeaders ?? []).map((h) => h.toLowerCase()),
    ],
    metricsEnabled: obs.metrics ?? true,
    loggingEnabled: obs.logging ?? true,
    logSink: obs.logSink,
    service: obs.service ?? 'nen-gateway',
    auditEnabled: audit.enabled ?? true,
    auditSink: audit.sink,
    auditMaxRecords: audit.maxRecords ?? 10000,
    fetchImpl: config.fetchImpl ?? fetch,
  };
}

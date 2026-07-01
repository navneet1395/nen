/**
 * Tamper-evident audit log — the compliance layer.
 *
 * Every security-relevant Gateway event (handshake, rekey, terminate, auth
 * failure, decrypt failure, license block) is appended as a record whose hash
 * chains to the previous record: `hash_n = SHA256(hash_{n-1} || record_n)`.
 * Editing or dropping any past record breaks the chain from that point on, so
 * `verifyIntegrity()` can prove the log wasn't altered after the fact — the
 * property SOC2 / HIPAA / PCI auditors actually ask for.
 *
 * Records carry metadata only (same discipline as the logger) — never payloads.
 * The evidence export is the artifact you hand an auditor: the chain plus its
 * verification result and a control-mapping summary.
 */
import { createHash } from 'node:crypto';
import type { GatewayEvent, GatewayEventBus, GatewayEventType } from '../observability/events';

/** The subset of events that are compliance-relevant (security lifecycle). */
const AUDITED: ReadonlySet<GatewayEventType> = new Set<GatewayEventType>([
  'handshake',
  'rotate',
  'rekey',
  'terminate',
  'auth.failed',
  'decrypt.failed',
  'request.rejected',
  'license.blocked',
  'license.refreshed',
]);

export interface AuditRecord {
  /** Monotonic index in the chain, starting at 0. */
  seq: number;
  ts: number;
  event: GatewayEventType;
  sessionId?: string;
  method?: string;
  path?: string;
  status?: number;
  code?: string;
  /** hex SHA-256 chaining hash for this record. */
  hash: string;
  /** hash of the previous record (`GENESIS` for the first). */
  prevHash: string;
}

const GENESIS = '0'.repeat(64);

export interface AuditSink {
  (record: AuditRecord): void;
}

export interface AuditLogConfig {
  /** Optional external sink (append to file/DB/SIEM). Called after in-memory append. */
  sink?: AuditSink;
  /** Cap the in-memory ring (0 = unbounded). External sink still sees everything. */
  maxRecords?: number;
}

export interface EvidenceExport {
  generatedAt: string;
  recordCount: number;
  integrity: { valid: boolean; brokenAtSeq?: number };
  /** Rollup counts by event type — the summary an auditor skims first. */
  summary: Record<string, number>;
  /** Control-framework hints, mapped from what the log demonstrates. */
  controls: Array<{ framework: string; control: string; evidence: string }>;
  records: AuditRecord[];
}

export class AuditLog {
  private records: AuditRecord[] = [];
  private lastHash = GENESIS;
  private seq = 0;
  private readonly config: AuditLogConfig;

  constructor(config: AuditLogConfig = {}) {
    this.config = config;
  }

  attach(bus: GatewayEventBus): () => void {
    return bus.on((e) => {
      if (AUDITED.has(e.type)) this.append(e);
    });
  }

  private hashRecord(base: Omit<AuditRecord, 'hash'>): string {
    const canonical = JSON.stringify([
      base.seq,
      base.ts,
      base.event,
      base.sessionId ?? '',
      base.method ?? '',
      base.path ?? '',
      base.status ?? '',
      base.code ?? '',
      base.prevHash,
    ]);
    return createHash('sha256').update(canonical).digest('hex');
  }

  append(e: GatewayEvent): AuditRecord {
    const base: Omit<AuditRecord, 'hash'> = {
      seq: this.seq++,
      ts: e.ts,
      event: e.type,
      sessionId: e.sessionId,
      method: e.method,
      path: e.path,
      status: e.status,
      code: e.code,
      prevHash: this.lastHash,
    };
    const hash = this.hashRecord(base);
    const record: AuditRecord = { ...base, hash };
    this.lastHash = hash;

    this.records.push(record);
    if (this.config.maxRecords && this.records.length > this.config.maxRecords) {
      this.records.shift();
    }
    this.config.sink?.(record);
    return record;
  }

  /**
   * Recompute the chain and confirm nothing was altered. Verifies against the
   * full in-memory set; if `maxRecords` trimmed the head, verification starts
   * from the oldest retained record's `prevHash`.
   */
  verifyIntegrity(): { valid: boolean; brokenAtSeq?: number } {
    let prev = this.records.length ? this.records[0].prevHash : GENESIS;
    for (const r of this.records) {
      if (r.prevHash !== prev) return { valid: false, brokenAtSeq: r.seq };
      const expected = this.hashRecord({ ...r });
      if (expected !== r.hash) return { valid: false, brokenAtSeq: r.seq };
      prev = r.hash;
    }
    return { valid: true };
  }

  /** The auditor-facing artifact. */
  export(): EvidenceExport {
    const summary: Record<string, number> = {};
    for (const r of this.records) summary[r.event] = (summary[r.event] ?? 0) + 1;

    const has = (t: GatewayEventType) => (summary[t] ?? 0) > 0;
    const controls: EvidenceExport['controls'] = [];
    if (has('handshake')) {
      controls.push({
        framework: 'SOC2',
        control: 'CC6.1 — logical access / encryption in transit',
        evidence: 'Post-quantum session establishment is logged per handshake.',
      });
      controls.push({
        framework: 'HIPAA',
        control: '§164.312(e)(1) — transmission security',
        evidence: 'Payloads are encrypted end-to-end past TLS termination; sessions audited.',
      });
    }
    if (has('auth.failed') || has('decrypt.failed') || has('request.rejected')) {
      controls.push({
        framework: 'SOC2',
        control: 'CC7.2 — security event monitoring',
        evidence: 'Authentication and decryption failures are recorded with ISO error codes.',
      });
      controls.push({
        framework: 'PCI-DSS',
        control: 'Req 10 — track and monitor access',
        evidence: 'Tamper-evident, hash-chained record of every access-control failure.',
      });
    }
    if (has('rekey')) {
      controls.push({
        framework: 'PCI-DSS',
        control: 'Req 3.6 — key management',
        evidence: 'In-session key rotation (rekey ratchet) is recorded.',
      });
    }

    return {
      generatedAt: new Date().toISOString(),
      recordCount: this.records.length,
      integrity: this.verifyIntegrity(),
      summary,
      controls,
      records: [...this.records],
    };
  }

  /** All records (read-only copy). */
  all(): AuditRecord[] {
    return [...this.records];
  }
}

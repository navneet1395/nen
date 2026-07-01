/**
 * Structured logger — one JSON line per event. Critically: it logs request
 * *metadata* (method, path, status, session, ISO code, duration), never the
 * decrypted body. The whole point of Nen is that payloads don't leak into logs;
 * a Gateway that logged plaintext bodies would defeat itself. If an operator
 * genuinely needs payload inspection they opt in explicitly with a redaction
 * allowlist — that path is a later phase and is off by default here.
 */
import type { GatewayEvent, GatewayEventBus } from './events';

export type LogSink = (line: string) => void;

export interface LoggerConfig {
  /** Where lines go. Defaults to console.log. */
  sink?: LogSink;
  /** Set false to silence (metrics/audit still run). Default true. */
  enabled?: boolean;
  /** Service name stamped on every line. */
  service?: string;
}

function levelFor(type: GatewayEvent['type']): 'info' | 'warn' | 'error' {
  switch (type) {
    case 'auth.failed':
    case 'decrypt.failed':
    case 'request.rejected':
      return 'warn';
    case 'license.blocked':
      return 'error';
    default:
      return 'info';
  }
}

export class Logger {
  private readonly sink: LogSink;
  private readonly enabled: boolean;
  private readonly service: string;

  constructor(config: LoggerConfig = {}) {
    this.sink = config.sink ?? ((line) => console.log(line));
    this.enabled = config.enabled ?? true;
    this.service = config.service ?? 'nen-gateway';
  }

  attach(bus: GatewayEventBus): () => void {
    return bus.on((e) => this.write(e));
  }

  private write(e: GatewayEvent): void {
    if (!this.enabled) return;
    // Only metadata fields are ever serialized — no payload field exists to leak.
    const line = JSON.stringify({
      level: levelFor(e.type),
      service: this.service,
      time: new Date(e.ts).toISOString(),
      event: e.type,
      sessionId: e.sessionId,
      method: e.method,
      path: e.path,
      status: e.status,
      code: e.code,
      durationMs: e.durationMs,
      pq: e.pq,
      detail: e.detail,
    });
    this.sink(line);
  }
}

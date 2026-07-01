/**
 * The Gateway event bus — the single seam every observability and compliance
 * consumer hooks into. Metrics, the structured logger, the audit log, and any
 * future OpenTelemetry exporter all subscribe here rather than being wired into
 * the request pipeline directly. That keeps the pipeline clean and lets later
 * phases add exporters without touching the hot path.
 */

/** Every lifecycle moment the Gateway emits. */
export type GatewayEventType =
  // session lifecycle
  | 'handshake'
  | 'rotate'
  | 'rekey'
  | 'terminate'
  // request lifecycle
  | 'request.received'
  | 'request.forwarded'
  | 'request.completed'
  | 'request.rejected'
  // crypto failures (carry an ISO-xxxx code)
  | 'auth.failed'
  | 'decrypt.failed'
  // licensing / control plane
  | 'license.blocked'
  | 'license.refreshed';

export interface GatewayEvent {
  type: GatewayEventType;
  /** Milliseconds since epoch. */
  ts: number;
  /** Session id, when the event belongs to a session. */
  sessionId?: string;
  /** HTTP method, for request events. */
  method?: string;
  /** Request pathname (never query — query can hold secrets). */
  path?: string;
  /** Upstream / response status, for completed requests. */
  status?: number;
  /** Stable ISO-xxxx error code, for failures. */
  code?: string;
  /** Wall-clock duration of the request in ms. */
  durationMs?: number;
  /** Post-quantum vs classical negotiation, for handshakes. */
  pq?: boolean;
  /** Free-form, already-safe detail (never raw payloads). */
  detail?: string;
}

export type GatewayEventListener = (event: GatewayEvent) => void;

/** A tiny synchronous emitter — no deps, no backpressure, listeners must be fast. */
export class GatewayEventBus {
  private listeners = new Set<GatewayEventListener>();

  on(listener: GatewayEventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event: Omit<GatewayEvent, 'ts'> & { ts?: number }): void {
    const full: GatewayEvent = { ts: event.ts ?? Date.now(), ...event };
    for (const listener of this.listeners) {
      try {
        listener(full);
      } catch {
        // An observability listener must never break the request pipeline.
      }
    }
  }
}

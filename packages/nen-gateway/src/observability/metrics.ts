/**
 * Metrics — counters + histograms fed off the event bus, exposed as Prometheus
 * text so any Grafana / OTel-collector scrape target can read them. No metrics
 * library dependency: the exposition format is stable and tiny.
 */
import type { GatewayEvent, GatewayEventBus } from './events';

interface Snapshot {
  handshakes: number;
  handshakesPq: number;
  rotations: number;
  rekeys: number;
  terminations: number;
  requestsReceived: number;
  requestsCompleted: number;
  requestsRejected: number;
  authFailures: number;
  decryptFailures: number;
  licenseBlocks: number;
  /** requests completed, bucketed by status class (2xx/4xx/5xx). */
  status2xx: number;
  status4xx: number;
  status5xx: number;
  /** ISO-xxxx failure code -> count. */
  errorCodes: Record<string, number>;
  /** crude latency accumulation for an average (ms). */
  durationSumMs: number;
  durationCount: number;
}

function emptySnapshot(): Snapshot {
  return {
    handshakes: 0,
    handshakesPq: 0,
    rotations: 0,
    rekeys: 0,
    terminations: 0,
    requestsReceived: 0,
    requestsCompleted: 0,
    requestsRejected: 0,
    authFailures: 0,
    decryptFailures: 0,
    licenseBlocks: 0,
    status2xx: 0,
    status4xx: 0,
    status5xx: 0,
    errorCodes: {},
    durationSumMs: 0,
    durationCount: 0,
  };
}

export class Metrics {
  private s = emptySnapshot();

  /** Wire this Metrics instance to an event bus. Returns an unsubscribe fn. */
  attach(bus: GatewayEventBus): () => void {
    return bus.on((e) => this.record(e));
  }

  record(e: GatewayEvent): void {
    switch (e.type) {
      case 'handshake':
        this.s.handshakes++;
        if (e.pq) this.s.handshakesPq++;
        break;
      case 'rotate':
        this.s.rotations++;
        break;
      case 'rekey':
        this.s.rekeys++;
        break;
      case 'terminate':
        this.s.terminations++;
        break;
      case 'request.received':
        this.s.requestsReceived++;
        break;
      case 'request.completed':
        this.s.requestsCompleted++;
        if (typeof e.status === 'number') {
          if (e.status < 400) this.s.status2xx++;
          else if (e.status < 500) this.s.status4xx++;
          else this.s.status5xx++;
        }
        if (typeof e.durationMs === 'number') {
          this.s.durationSumMs += e.durationMs;
          this.s.durationCount++;
        }
        break;
      case 'request.rejected':
        this.s.requestsRejected++;
        if (e.code) this.s.errorCodes[e.code] = (this.s.errorCodes[e.code] ?? 0) + 1;
        break;
      case 'auth.failed':
        this.s.authFailures++;
        if (e.code) this.s.errorCodes[e.code] = (this.s.errorCodes[e.code] ?? 0) + 1;
        break;
      case 'decrypt.failed':
        this.s.decryptFailures++;
        if (e.code) this.s.errorCodes[e.code] = (this.s.errorCodes[e.code] ?? 0) + 1;
        break;
      case 'license.blocked':
        this.s.licenseBlocks++;
        break;
    }
  }

  /** Structured snapshot (for a JSON /health or programmatic reads). */
  snapshot(): Readonly<Snapshot> & { avgDurationMs: number } {
    return {
      ...this.s,
      avgDurationMs: this.s.durationCount ? this.s.durationSumMs / this.s.durationCount : 0,
    };
  }

  /** Prometheus text exposition (content-type text/plain; version=0.0.4). */
  toPrometheus(): string {
    const s = this.s;
    const lines: string[] = [];
    const c = (name: string, help: string, value: number) => {
      lines.push(`# HELP ${name} ${help}`);
      lines.push(`# TYPE ${name} counter`);
      lines.push(`${name} ${value}`);
    };
    c('nen_gateway_handshakes_total', 'Sessions established.', s.handshakes);
    c('nen_gateway_handshakes_pq_total', 'Handshakes that negotiated post-quantum.', s.handshakesPq);
    c('nen_gateway_rotations_total', 'Session key rotations.', s.rotations);
    c('nen_gateway_rekeys_total', 'In-session rekey ratchets.', s.rekeys);
    c('nen_gateway_terminations_total', 'Sessions terminated.', s.terminations);
    c('nen_gateway_requests_received_total', 'Protected requests received.', s.requestsReceived);
    c('nen_gateway_requests_completed_total', 'Protected requests completed.', s.requestsCompleted);
    c('nen_gateway_requests_rejected_total', 'Requests rejected before reaching upstream.', s.requestsRejected);
    c('nen_gateway_auth_failures_total', 'Request authentication failures.', s.authFailures);
    c('nen_gateway_decrypt_failures_total', 'Payload decryption failures.', s.decryptFailures);
    c('nen_gateway_license_blocks_total', 'Requests blocked by the license gate.', s.licenseBlocks);

    lines.push('# HELP nen_gateway_responses_total Completed responses by status class.');
    lines.push('# TYPE nen_gateway_responses_total counter');
    lines.push(`nen_gateway_responses_total{class="2xx"} ${s.status2xx}`);
    lines.push(`nen_gateway_responses_total{class="4xx"} ${s.status4xx}`);
    lines.push(`nen_gateway_responses_total{class="5xx"} ${s.status5xx}`);

    if (Object.keys(s.errorCodes).length) {
      lines.push('# HELP nen_gateway_errors_total Failures by stable ISO-xxxx code.');
      lines.push('# TYPE nen_gateway_errors_total counter');
      for (const [code, n] of Object.entries(s.errorCodes)) {
        lines.push(`nen_gateway_errors_total{code="${code}"} ${n}`);
      }
    }

    const avg = s.durationCount ? s.durationSumMs / s.durationCount : 0;
    lines.push('# HELP nen_gateway_request_duration_ms_avg Average request duration in ms.');
    lines.push('# TYPE nen_gateway_request_duration_ms_avg gauge');
    lines.push(`nen_gateway_request_duration_ms_avg ${avg.toFixed(3)}`);

    return lines.join('\n') + '\n';
  }
}

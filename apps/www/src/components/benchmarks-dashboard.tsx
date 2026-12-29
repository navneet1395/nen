import {
  Activity,
  RotateCcw,
  Clock,
  Users,
  ArrowRightLeft,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";
import data from "@/data/bench-data.json";

function StatCard({
  title,
  value,
  unit,
  description,
}: {
  title: string;
  value: number;
  unit: string;
  description: string;
}) {
  const displayValue =
    value < 1 ? value.toFixed(3) : value < 10 ? value.toFixed(1) : Math.round(value);

  return (
    <div className="flex flex-col p-5 glass rounded-2xl">
      <div className="text-muted-foreground/80 text-xs font-semibold uppercase tracking-wider mb-2">
        {title}
      </div>
      <div className="flex items-baseline gap-2 mb-2">
        <div className="text-3xl md:text-4xl font-extrabold text-foreground tabular-nums tracking-tight">
          {displayValue}
        </div>
        <div className="text-sm text-primary font-medium">{unit}</div>
      </div>
      <div className="text-muted-foreground text-xs leading-relaxed">{description}</div>
    </div>
  );
}

/** Six data points: plain bars with their values, readable without hovering. */
function ThroughputChart() {
  const levels = data.loadtest.levels;
  const max = Math.max(...levels.map((l) => l.throughputReqPerSec));

  return (
    <figure className="w-full">
      <figcaption className="text-xs text-muted-foreground mb-4">
        Requests per second, by concurrent clients
      </figcaption>
      <ol className="flex flex-col gap-3">
        {levels.map((l) => (
          <li key={l.concurrency} className="grid grid-cols-[2.5rem_1fr_11rem] items-center gap-3 text-sm">
            <span className="text-right tabular-nums text-muted-foreground">{l.concurrency}</span>
            <span className="h-6 rounded-r bg-primary/10">
              <span
                className="block h-full rounded-r bg-primary/70"
                style={{ width: `${(l.throughputReqPerSec / max) * 100}%` }}
              />
            </span>
            <span className="tabular-nums text-foreground">
              {Math.round(l.throughputReqPerSec)}
              <span className="text-muted-foreground"> · p99 {Math.round(l.latencyMs.p99)} ms</span>
            </span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

function OverheadTable() {
  const scaling = data.profile.payloadScaling;

  return (
    <div className="overflow-x-auto w-full mt-6 rounded-xl border border-border bg-muted/20">
      <table className="w-full text-left border-collapse min-w-[600px]">
        <thead>
          <tr className="border-b border-border bg-muted/30">
            <th className="py-3 px-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground/80">
              Payload
            </th>
            <th className="py-3 px-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground/80">
              Plaintext
            </th>
            <th className="py-3 px-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground/80">
              Wire Size
            </th>
            <th className="py-3 px-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground/80">
              Overhead
            </th>
            <th className="py-3 px-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground/80">
              p50 Latency
            </th>
            <th className="py-3 px-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground/80">
              p99 Latency
            </th>
          </tr>
        </thead>
        <tbody>
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {scaling.map((s: any, i: number) => (
            <tr
              key={i}
              className="border-b border-border/50 hover:bg-muted/30 transition-colors last:border-0"
            >
              <td className="py-3 px-4 text-sm font-semibold text-foreground/80">
                {s.label}
              </td>
              <td className="py-3 px-4 text-sm font-mono text-muted-foreground/80">
                {(s.plaintextBytes / 1024).toFixed(1)} KB
              </td>
              <td className="py-3 px-4 text-sm font-mono text-muted-foreground/80">
                {(s.wireBytes / 1024).toFixed(1)} KB
              </td>
              <td className="py-3 px-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-mono text-primary font-medium">
                    {s.wireOverheadRatio}x
                  </span>
                  <div className="w-16 h-1.5 bg-muted/50 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary/60"
                      style={{
                        width: `${Math.min((s.wireOverheadRatio - 1) * 200, 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </td>
              <td className="py-3 px-4 text-sm font-mono text-muted-foreground">
                {s.roundTripMs.p50} ms
              </td>
              <td className="py-3 px-4 text-sm font-mono text-muted-foreground">
                {s.roundTripMs.p99} ms
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ScenarioCard({
  icon: Icon,
  title,
  metric,
  unit,
  desc,
}: {
  icon: LucideIcon;
  title: string;
  metric: number;
  unit: string;
  desc: string;
}) {
  return (
    <div className="flex items-start gap-4 p-5 glass">
      <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-primary/10 border border-primary/15 flex items-center justify-center text-primary mt-1">
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <h4 className="text-foreground/80 font-semibold mb-1">{title}</h4>
        <div className="flex items-baseline gap-1.5 mb-1.5">
          <span className="text-2xl font-bold text-foreground tracking-tight">{metric}</span>
          <span className="text-sm text-primary font-medium">{unit}</span>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
      </div>
    </div>
  );
}

export function BenchmarksDashboard() {
  const peak = data.loadtest.peakThroughput;
  const prof = data.profile;
  const scen = data.scenarios;

  return (
    <section
      className="w-full py-24 relative overflow-hidden"
      id="performance"
    >
      {/* Background decoration */}
      <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-candy-blue/20 to-transparent" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 relative z-10 flex flex-col gap-8">

        <div className="text-center mb-8">
          <div className="inline-flex items-center rounded-full border border-primary/20 px-4 py-1.5 text-xs font-semibold bg-primary/5 text-primary mb-5">
            <Activity className="w-3.5 h-3.5 mr-1" /> Performance & Scale
          </div>
          <h2 className="text-3xl md:text-5xl font-bold tracking-tight mb-4">
            The full <span className="gradient-text">run</span>
          </h2>
          <p className="text-muted-foreground max-w-2xl mx-auto text-lg leading-relaxed">
            One dev-server instance on a laptop. Expect different numbers on
            your infrastructure.
          </p>
        </div>

        {/* Big Container 1: Throughput & Scaling */}
        <div className="p-6 sm:p-10 glass-strong rounded-3xl">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-16">
            <div className="lg:col-span-5 flex flex-col justify-center">
              <h3 className="text-2xl font-bold text-foreground mb-3">Sustained Throughput</h3>
              <p className="text-muted-foreground/80 leading-relaxed mb-8">
                Throughput peaks at 50 concurrent clients. Past that it stops improving, and p99 latency climbs above one second as the single Node.js event loop saturates.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <StatCard
                  title="Peak Throughput"
                  value={peak.reqPerSec}
                  unit="req/s"
                  description={`At concurrency ${peak.concurrency} with 0% errors.`}
                />
                <StatCard
                  title="ML-KEM Handshake"
                  value={prof.handshakeMs}
                  unit="ms"
                  description="Initial key exchange latency."
                />
              </div>
            </div>
            <div className="lg:col-span-7 flex flex-col justify-center min-w-0 w-full">
              <ThroughputChart />
            </div>
          </div>
        </div>

        {/* Big Container 2: Overhead & Profile */}
        <div className="p-6 sm:p-10 glass-strong rounded-3xl">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-16">
            <div className="lg:col-span-4 flex flex-col justify-center">
              <h3 className="text-2xl font-bold text-foreground mb-3">Microsecond Overhead</h3>
              <p className="text-muted-foreground/80 leading-relaxed mb-8">
                ChaCha20-Poly1305 runs in WebAssembly. The crypto itself is a small fraction of each round trip; base64 adds about a third to the wire size.
              </p>
              <div className="grid grid-cols-1 gap-4">
                <StatCard
                  title="Crypto Engine"
                  value={prof.clientCryptoMsPerOp.p50}
                  unit="ms/op"
                  description="To encrypt & decrypt a typical payload."
                />
                <StatCard
                  title="Wire Size Inflation"
                  value={prof.payloadScaling[0].wireOverheadRatio}
                  unit="x"
                  description="For a base64 encoded 1KB JSON structure."
                />
              </div>
            </div>
            <div className="lg:col-span-8 flex flex-col justify-center min-w-0 w-full">
              <OverheadTable />
            </div>
          </div>
        </div>

        {/* Big Container 3: Stress Tests */}
        {scen && (
          <div className="p-6 sm:p-10 glass-strong rounded-3xl">
            <div className="mb-8 max-w-2xl">
              <h3 className="text-2xl font-bold text-foreground mb-3">
                Real-World Scenarios
              </h3>
              <p className="text-muted-foreground/80 leading-relaxed">
                Session churn, connection bursts, and long-lived sessions, run against the same server.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              <ScenarioCard
                icon={Users}
                title="Concurrent Handshakes"
                metric={scen.concurrentHandshakes.peak.throughputReqPerSec}
                unit="hs/s"
                desc={`Sustained ML-KEM-768 handshakes per sec during peak burst (C=${scen.concurrentHandshakes.peak.concurrency}).`}
              />
              <ScenarioCard
                icon={RotateCcw}
                title="Key Rotation"
                metric={scen.keyRotation.rotationLatencyMs.p50}
                unit="ms"
                desc={`p50 latency to renegotiate keys mid-session while under load. Normal requests stayed at ${scen.keyRotation.normalLatencyMs.p50}ms.`}
              />
              <ScenarioCard
                icon={Clock}
                title="Long-Lived Sessions"
                metric={scen.longLivedSession.latencyDrift.driftMs}
                unit="ms drift"
                desc={`Negligible latency drift over ${scen.longLivedSession.durationSec}s session (${scen.longLivedSession.totalRequests} reqs). Growth: ${scen.longLivedSession.memoryGrowthMB}MB.`}
              />
              <ScenarioCard
                icon={ArrowRightLeft}
                title="Multi-User Burst"
                metric={scen.multiUserBurst.aggregateThroughput}
                unit="req/s"
                desc={`Aggregate throughput when ${Math.max(...scen.multiUserBurst.levels)} distinct users simultaneously execute full CRUD lifecycles.`}
              />
              <ScenarioCard
                icon={RefreshCw}
                title="Session Churn"
                metric={scen.sessionChurn.sessionsPerSec}
                unit="sess/s"
                desc={`Sustained create/destroy cycles per second over ${scen.sessionChurn.totalSessions} sessions. ${scen.sessionChurn.errors} errors.`}
              />
            </div>
          </div>
        )}

        <div className="mt-8 text-center text-xs text-muted-foreground/60 font-mono">
          Measured on: {data.env.platform} • Node {data.env.node} •{" "}
          {data.env.cpus} CPUs • dev-server (single instance)
        </div>
      </div>
    </section>
  );
}

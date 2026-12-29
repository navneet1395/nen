import type { Metadata } from "next";
import Link from "next/link";
import { Geist_Mono } from "next/font/google";
import {
  ArrowRight,
  Building2,
  Check,
  Code2,
  Database,
  FileWarning,
  Landmark,
  Layers,
  Lock,
  ServerCog,
  Shield,
  Stethoscope,
  Zap,
} from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { CodeBlock } from "@/components/code-block";
import { SequenceDiagram } from "@/components/sequence-diagram";
import { InteractiveDemo } from "@/components/interactive-demo";
import { BenchmarksDashboard } from "@/components/benchmarks-dashboard";
import { LenisShell } from "@/components/v2/lenis-shell";
import { AsciiArtStage } from "@/components/v2/ascii-art-stage";
import { AsciiDecode } from "@/components/v2/ascii-decode";
import { AsciiWildlifeBackdrop } from "@/components/v2/ascii-wildlife-backdrop";
import { CryptoTelemetryPanel } from "@/components/v2/crypto-telemetry-panel";
import { CryptoDiscoverySection } from "@/components/v2/crypto-discovery-section";
import { V2HeroStage } from "@/components/v2/v2-hero-stage";

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title:
    "Nen | Post-Quantum Payload Encryption, CBOM Scanner & PQC Readiness",
  description:
    "TLS protects the channel. Nen keeps API payloads as ciphertext past TLS termination using NEN-PROTOCOL-V3 (hybrid X25519 + ML-KEM-768), with live TLS/API scanning, CycloneDX 1.5 CBOM reports, and SBOM, QBOM, HSM, PKI, and PQC migration assessments.",
  keywords: [
    "NEN-PROTOCOL-V3",
    "post-quantum readiness",
    "FIPS 203",
    "ML-KEM-768",
    "X25519MLKEM768",
    "CBOM",
    "SBOM",
    "QBOM",
    "HSM",
    "cryptographic discovery",
    "PKI assessment",
    "PQC migration planning",
    "application-layer encryption for APIs",
    "TLS + Nen",
    "encrypt LLM prompts compliance",
    "@withnen/gateway",
    "@withnen/seal",
    "withnen-seal",
    "@withnen/adapters",
  ],
  alternates: {
    canonical: "https://withnen.com",
  },
  openGraph: {
    title:
      "Nen | Post-Quantum Payload Encryption, CBOM Scanner & PQC Readiness",
    description:
      "TLS protects the channel. Nen keeps API payloads as ciphertext past TLS termination and delivers cryptographic discovery, CycloneDX 1.5 CBOM reports, and SBOM, QBOM, HSM, and PQC migration work.",
    url: "https://withnen.com",
    siteName: "Nen",
    type: "website",
  },
};

const PROBLEM_CARDS = [
  {
    icon: FileWarning,
    title: "Logs & observability",
    body: "Request and response bodies in your logging pipeline stay ciphertext. No plaintext PII, PHI, or prompts ever sit in a log index.",
  },
  {
    icon: Database,
    title: "Databases & queues",
    body: "Payloads you choose not to decrypt rest as ciphertext. ML-KEM key exchange shields stored data against harvest-now-decrypt-later collection.",
  },
  {
    icon: ServerCog,
    title: "Proxies & third-party hops",
    body: "Intermediaries — CDNs, edge workers, load balancers, and forwarders — observe only base64 ciphertext instead of your payload.",
  },
] as const;

const DX_CHECKS = [
  "Drop-in fetch replacement",
  "Mandatory per-request HMAC",
  "Encrypted SSE streaming",
  "Redis / edge sessions",
] as const;

const AUDIENCE_CARDS = [
  {
    icon: Landmark,
    title: "FinTech & Banking",
    body: "Keep transaction payloads as ciphertext past TLS termination through logs, proxies, and stores. Protect recorded traffic against future quantum decryption.",
  },
  {
    icon: Stethoscope,
    title: "Healthcare",
    body: "Keep ePHI encrypted from the device to the single service that needs it. Shrink the plaintext surface your compliance auditor reviews.",
  },
  {
    icon: Building2,
    title: "AI Platforms",
    body: "Encrypt prompts and streamed responses across your own infrastructure with encrypted SSE streams.",
  },
] as const;

const FEATURE_CARDS = [
  {
    icon: Shield,
    title: "Post-quantum key exchange",
    body: "ML-KEM-768 (FIPS 203) drives the handshake with opt-in ML-DSA-65 (FIPS 204) identity. Recorded ciphertext resists harvest-now-decrypt-later attacks.",
  },
  {
    icon: Zap,
    title: "Base64 wire format",
    body: "The Wasm core emits base64 directly. Wire overhead stays under 1.4x raw bytes rather than ~4.9x number-array encoding.",
  },
  {
    icon: Layers,
    title: "Mandatory per-request HMAC",
    body: "Every request carries an HMAC-SHA256 signature over METHOD, PATH, TIMESTAMP, and NONCE. Mandatory verification closes auth-downgrade paths.",
  },
  {
    icon: Database,
    title: "Edge-ready sessions",
    body: "SessionStore supports in-memory, Redis, and REST-based Upstash backends for stateless scaling across Workers and Edge runtimes.",
  },
  {
    icon: Code2,
    title: "Encrypted SSE streaming",
    body: "nenStream encrypts every chunk with ChaCha20-Poly1305 and an XOR-counter nonce, decrypting tokens cleanly as they arrive.",
  },
  {
    icon: ArrowRight,
    title: "Drop-in integration",
    body: "Combine withNen middleware and nenFetch in Next.js App Router. Move from npx create-nen-app to a live handshake in ten lines.",
  },
] as const;

export default function Home() {
  return (
    <LenisShell
      className={`${geistMono.variable} v2-stage relative flex flex-col min-h-screen bg-background text-foreground selection:bg-primary/25`}
    >
      {/* Scroll-zoned procedural ASCII wildlife (butterflies -> frogs -> koi -> jellyfish) */}
      <AsciiWildlifeBackdrop />

      <div className="relative z-10 flex flex-col min-h-screen">
        <SiteHeader />

        <main className="flex-1 flex flex-col w-full overflow-x-clip items-center">
          {/* ───────────────────────── Hero ───────────────────────── */}
          <V2HeroStage />

          {/* ───────── Animated ASCII Carrier Pulse Divider ───────── */}
          <div
            aria-hidden="true"
            className="w-full max-w-5xl mx-auto px-6 -mt-4 mb-6 opacity-75 dark:opacity-85 v2-dissolve-edges"
          >
            <AsciiArtStage
              piece="pulse-line"
              mode="divider"
              speed={0.85}
              maxFps={20}
              minFontSize={8}
              maxFontSize={12}
            />
          </div>

          {/* ─────────────────── The problem (tension) ─────────────────── */}
          <section className="w-full relative py-20 md:py-28">
            <div className="max-w-5xl mx-auto px-6 relative z-10">
              <AsciiDecode preset="decode" duration="fast" lazy revealOnHydrate>
                <div className="text-center mb-14 rounded-3xl bg-background/75 px-6 py-8 border border-border/50">
                  <div
                    data-ascii="fade"
                    className="inline-flex items-center rounded-full border border-border/80 px-4 py-1.5 text-xs font-mono uppercase tracking-[0.14em] bg-background/85 text-muted-foreground mb-5"
                  >
                    The gap nobody guards
                  </div>
                  <h2 className="text-3xl md:text-5xl font-bold tracking-tight mb-5 text-balance">
                    TLS did its job. Then it handed off{" "}
                    <span className="gradient-text">your plaintext.</span>
                  </h2>
                  <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed text-pretty">
                    TLS encrypts the channel and stops at termination — the load
                    balancer, CDN edge, or serverless runtime. Beyond that point,
                    your payload travels in the clear. That boundary marks where
                    TLS ends and Nen begins.
                  </p>
                </div>
              </AsciiDecode>

              <div className="grid md:grid-cols-3 gap-6">
                {PROBLEM_CARDS.map(({ icon: Icon, title, body }) => (
                  <div
                    key={title}
                    className="rounded-[1.6rem] p-1.5 v2-bezel-shell transition-transform duration-300 v2-ease-out hover:-translate-y-0.5"
                  >
                    <article className="h-full rounded-[calc(1.6rem-0.375rem)] v2-bezel-core p-6 flex flex-col">
                      <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-5 text-primary">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="text-lg font-semibold text-foreground mb-2.5">
                        {title}
                      </h3>
                      <p className="text-muted-foreground text-sm leading-relaxed">
                        {body}
                      </p>
                    </article>
                  </div>
                ))}
              </div>

              <div className="text-center mt-12">
                <Link
                  href="/why-not-cloudflare"
                  className="group inline-flex items-center gap-2.5 h-11 pl-5 pr-2 rounded-full border border-primary/25 bg-background/85 backdrop-blur-md text-sm font-semibold hover:border-primary/45 hover:text-primary transition-all duration-300 v2-ease-out active:scale-[0.97]"
                >
                  <span>TLS + Nen, explained</span>
                  <span className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center transition-transform duration-300 group-hover:translate-x-0.5">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </Link>
              </div>
            </div>
          </section>

          {/* ─────────────── The fix (relief + ease) ─────────────── */}
          <section className="w-full py-20 md:py-28 relative">
            <div className="mx-auto px-6 max-w-5xl">
              <AsciiDecode preset="terminal" duration="fast" lazy revealOnHydrate>
                <div className="text-center mb-14 rounded-3xl bg-background/75 px-6 py-8 border border-border/50">
                  <h2 className="text-3xl md:text-5xl font-bold tracking-tight mb-5 text-balance">
                    You already wrote{" "}
                    <span className="gradient-text">90% of this</span>
                  </h2>
                  <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed">
                    Swap{" "}
                    <code className="text-primary bg-muted/60 px-1.5 py-0.5 rounded text-sm font-mono">
                      fetch
                    </code>{" "}
                    for{" "}
                    <code className="text-primary bg-muted/60 px-1.5 py-0.5 rounded text-sm font-mono">
                      nenFetch
                    </code>{" "}
                    on the client. Wrap your route with{" "}
                    <code className="text-primary bg-muted/60 px-1.5 py-0.5 rounded text-sm font-mono">
                      withNen
                    </code>{" "}
                    on the server. Handshakes, key rotation, HMAC checks, and
                    replay defense run underneath.
                  </p>
                </div>
              </AsciiDecode>

              <div className="grid md:grid-cols-2 gap-6 items-start">
                <div className="rounded-[1.6rem] p-1.5 v2-bezel-shell">
                  <div className="rounded-[calc(1.6rem-0.375rem)] v2-bezel-core p-6">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs text-primary uppercase tracking-wider font-mono font-semibold">
                        Client
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        @withnen/client
                      </span>
                    </div>
                    <CodeBlock>{`import { nenFetch } from "@withnen/client";

const res = await nenFetch("/api/claims", {
  method: "POST",
  body: JSON.stringify(claim),
});
// payload encrypted before it leaves the tab`}</CodeBlock>
                  </div>
                </div>

                <div className="rounded-[1.6rem] p-1.5 v2-bezel-shell">
                  <div className="rounded-[calc(1.6rem-0.375rem)] v2-bezel-core p-6">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs text-primary uppercase tracking-wider font-mono font-semibold">
                        Server
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        @withnen/server
                      </span>
                    </div>
                    <CodeBlock>{`import { withNen } from "@withnen/server";

export const POST = withNen(async (req, body) => {
  // body is already decrypted + verified
  return { ok: true };
});
// payload decrypted and ready for processing`}</CodeBlock>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 mt-12 text-sm text-foreground/80">
                {DX_CHECKS.map((feature) => (
                  <span
                    key={feature}
                    className="inline-flex items-center gap-2 rounded-full bg-background/80 px-3.5 py-1.5 border border-border/60"
                  >
                    <Check className="w-4 h-4 text-primary" /> {feature}
                  </span>
                ))}
              </div>
            </div>
          </section>

          {/* ─────── System Scan, SBOM/CBOM/QBOM/HSM & Discovery ─────── */}
          <CryptoDiscoverySection />

          {/* ─────────────── Honest trust boundary + Protocol Monitor ─────────────── */}
          <section className="w-full relative py-20 md:py-28">
            <div className="mx-auto px-6 max-w-5xl relative z-10 space-y-10">
              <AsciiDecode preset="decode" duration="fast" lazy revealOnHydrate>
                <div className="text-center rounded-3xl bg-background/75 px-6 py-8 border border-border/50">
                  <div
                    data-ascii="fade"
                    className="inline-flex items-center rounded-full border border-primary/25 px-4 py-1.5 text-xs font-mono uppercase tracking-[0.14em] bg-background/85 text-primary mb-5"
                  >
                    <Lock className="w-3.5 h-3.5 mr-1.5" /> Where the trust
                    boundary actually sits
                  </div>
                  <h2 className="text-3xl md:text-5xl font-bold tracking-tight mb-5">
                    No overclaims. <span className="gradient-text">Ever.</span>
                  </h2>
                  <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed">
                    A security engineer spots exaggeration in thirty seconds, so we
                    draw the boundary plainly.
                  </p>
                </div>
              </AsciiDecode>

              <div className="rounded-[1.6rem] p-1.5 v2-bezel-shell">
                <div className="rounded-[calc(1.6rem-0.375rem)] v2-bezel-core p-6 md:p-8">
                  <p className="text-lg leading-relaxed text-foreground/85">
                    <strong className="text-foreground">
                      Everything between the two Nen endpoints sees only
                      ciphertext.
                    </strong>{" "}
                    The two endpoints hold plaintext by design, because one side
                    writes the data and the other processes it. You choose where
                    those endpoints sit, pushing the trust boundary inward past
                    CDNs, edge workers, load balancers, and logs.
                  </p>
                </div>
              </div>

              <div className="w-full rounded-2xl bg-background/85">
                <SequenceDiagram
                  participants={[
                    { id: "client", name: "Browser", type: "client" },
                    { id: "cdn", name: "CDN / Edge", type: "server" },
                    { id: "proxy", name: "Proxy / Logs", type: "server" },
                    { id: "app", name: "Your API", type: "server" },
                  ]}
                  steps={[
                    {
                      id: "1",
                      from: "client",
                      to: "cdn",
                      label: "TLS (Channel Encrypted)",
                      color: "muted",
                    },
                    {
                      id: "2",
                      from: "cdn",
                      to: "proxy",
                      label: "TLS",
                      color: "muted",
                    },
                    {
                      id: "3",
                      from: "proxy",
                      to: "app",
                      label: "TLS",
                      color: "muted",
                    },
                    {
                      id: "4",
                      from: "client",
                      to: "app",
                      label: "Nen (Payload Ciphertext E2E)",
                      animated: true,
                      color: "primary",
                    },
                  ]}
                />
              </div>

              {/* Interactive ASCII Topology + Decode Stage */}
              <CryptoTelemetryPanel />

              <p className="text-sm text-foreground/80 rounded-xl bg-background/80 px-4 py-3 border border-border/60 inline-block">
                What we never claim: &ldquo;even a compromised terminating server
                sees only ciphertext.&rdquo; The terminating API decrypts by
                design. Read the{" "}
                <Link
                  href="/docs/threat-model"
                  className="text-primary hover:underline underline-offset-4"
                >
                  full threat model
                </Link>{" "}
                for exact scope and guarantees.
              </p>
            </div>
          </section>

          {/* ─────────────── Under the hood & Benchmarks ─────────────── */}
          <section id="demo" className="w-full py-20 md:py-28 relative">
            <div className="px-6 max-w-5xl mx-auto">
              <AsciiDecode preset="decode" duration="fast" lazy revealOnHydrate>
                <div className="text-center mb-14 rounded-3xl bg-background/75 px-6 py-8 border border-border/50">
                  <div
                    data-ascii="fade"
                    className="inline-flex items-center rounded-full border border-border/80 px-4 py-1.5 text-xs font-mono uppercase tracking-[0.14em] bg-background/85 text-muted-foreground mb-5"
                  >
                    Under the hood
                  </div>
                  <h2 className="text-3xl md:text-5xl font-bold tracking-tight mb-5">
                    What that one line{" "}
                    <span className="gradient-text">actually does</span>
                  </h2>
                  <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed">
                    Behind{" "}
                    <code className="text-primary bg-muted/60 px-1.5 py-0.5 rounded text-sm font-mono">
                      nenFetch
                    </code>{" "}
                    runs a full post-quantum handshake: ML-KEM key encapsulation,
                    optional ML-DSA identity signatures, and ChaCha20-Poly1305
                    sessions. Step through the exchange below.
                  </p>
                </div>
              </AsciiDecode>

              <div className="rounded-2xl bg-background/85">
                <InteractiveDemo />
              </div>
            </div>
          </section>

          <div className="w-full bg-background/75">
            <BenchmarksDashboard />
          </div>

          {/* ─────────────── AI wedge teaser ─────────────── */}
          <section className="w-full relative py-20 md:py-28">
            <div className="px-6 max-w-5xl mx-auto grid md:grid-cols-2 gap-12 items-center relative z-10">
              <div className="rounded-3xl bg-background/80 p-6 sm:p-8 border border-border/60">
                <div className="inline-flex items-center rounded-full border border-primary/25 px-4 py-1.5 text-xs font-mono uppercase tracking-[0.14em] bg-background/85 text-primary mb-5">
                  <Zap className="w-3.5 h-3.5 mr-1.5" /> The wedge — Secure AI
                </div>
                <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-5">
                  Encrypt LLM prompts{" "}
                  <span className="gradient-text">across your own stack</span>
                </h2>
                <p className="text-muted-foreground mb-4 leading-relaxed">
                  AI apps pass prompts, PHI, legal context, and financial
                  records through many internal hops. Nen keeps prompts and
                  streamed tokens as ciphertext from the browser to the backend
                  service calling the model.
                </p>
                <p className="text-sm text-muted-foreground mb-8">
                  Honest scope: this hides prompts from <em>your</em> edge,
                  logs, and proxies. It does{" "}
                  <strong className="text-foreground">not</strong> hide them
                  from the model provider, which decrypts to run inference.
                </p>
                <Link
                  href="/ai"
                  className="group inline-flex items-center gap-2.5 h-11 pl-5 pr-2 rounded-full border border-primary/25 bg-background/85 text-sm font-semibold hover:border-primary/45 hover:text-primary transition-all duration-300 v2-ease-out active:scale-[0.97]"
                >
                  <span>See the Secure AI page</span>
                  <span className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center transition-transform duration-300 group-hover:translate-x-0.5">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </Link>
              </div>

              <div className="rounded-[1.6rem] p-1.5 v2-bezel-shell">
                <div className="rounded-[calc(1.6rem-0.375rem)] v2-bezel-core p-6 font-mono text-sm text-muted-foreground">
                  <pre className="whitespace-pre-wrap leading-relaxed">{`const ai = createSecureOpenAI({ /* ... */ });

const stream = ai.chat.completions.stream({
  messages,
});

// prompts and streamed tokens stay E2E-encrypted
// from the browser to YOUR backend — your edge,
// CDN, logs, and proxies see only ciphertext.`}</pre>
                </div>
              </div>
            </div>
          </section>

          {/* ─────────────── Who reaches for this ─────────────── */}
          <section className="w-full py-20 md:py-28 relative">
            <div className="max-w-5xl mx-auto px-6">
              <div className="text-center mb-14 rounded-3xl bg-background/75 px-6 py-8 border border-border/50">
                <h2 className="text-3xl md:text-5xl font-bold tracking-tight mb-5">
                  Who reaches for <span className="gradient-text">this</span>
                </h2>
                <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed">
                  Security and platform teams at fintech, healthcare, and AI
                  organizations answering PQC-readiness audits who need working
                  code and verifiable architecture proof.
                </p>
              </div>

              <div className="grid md:grid-cols-3 gap-6">
                {AUDIENCE_CARDS.map(({ icon: Icon, title, body }) => (
                  <div
                    key={title}
                    className="rounded-[1.6rem] p-1.5 v2-bezel-shell transition-transform duration-300 v2-ease-out hover:-translate-y-0.5"
                  >
                    <article className="h-full rounded-[calc(1.6rem-0.375rem)] v2-bezel-core p-6 flex flex-col">
                      <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-5 text-primary">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="text-lg font-semibold text-foreground mb-2.5">
                        {title}
                      </h3>
                      <p className="text-muted-foreground text-sm leading-relaxed">
                        {body}
                      </p>
                    </article>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ─────────────── Feature grid ─────────────── */}
          <section className="w-full py-20 md:py-28 relative">
            <div className="max-w-5xl mx-auto px-6">
              <h2 className="text-3xl md:text-5xl text-center font-bold tracking-tight mb-4">
                <span className="gradient-text">Features</span>
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-12">
                {FEATURE_CARDS.map(({ icon: Icon, title, body }) => (
                  <div
                    key={title}
                    className="rounded-[1.5rem] p-1.5 v2-bezel-shell transition-transform duration-300 v2-ease-out hover:-translate-y-0.5"
                  >
                    <div className="h-full rounded-[calc(1.5rem-0.375rem)] v2-bezel-core p-6 flex flex-col">
                      <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center mb-5 border border-primary/15 text-primary">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="text-lg font-semibold mb-2.5 text-foreground">
                        {title}
                      </h3>
                      <p className="text-muted-foreground text-sm leading-relaxed">
                        {body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ─────────────── Closing CTA ─────────────── */}
          <section className="w-full py-20 md:py-28 relative overflow-hidden">
            <div className="max-w-4xl mx-auto px-6 relative z-10">
              <div className="rounded-[2rem] p-1.5 sm:p-2 v2-bezel-shell">
                <div className="relative overflow-hidden rounded-[calc(2rem-0.5rem)] v2-bezel-core px-6 py-16 md:px-12 md:py-20 text-center">
                  <AsciiDecode
                    preset="decode"
                    duration="fast"
                    lazy
                    revealOnHydrate
                    className="relative z-10"
                  >
                    <h2 className="text-3xl md:text-5xl font-bold tracking-tight mb-5 text-balance">
                      Keep TLS. Add the part{" "}
                      <span className="gradient-text-hero glow-text">
                        it can&apos;t reach.
                      </span>
                    </h2>
                    <p className="text-muted-foreground max-w-xl mx-auto mb-10 leading-relaxed">
                      The free SDK protects your payloads. The system scanner
                      exports your CBOM baseline. Our discovery work prepares
                      your full infrastructure for post-quantum migration.
                    </p>
                  </AsciiDecode>

                  <div className="flex flex-col sm:flex-row gap-4 justify-center relative z-10">
                    <Link
                      href="/docs/quickstart"
                      className="group inline-flex items-center justify-center gap-3 h-12 pl-6 pr-2.5 rounded-full bg-primary text-primary-foreground font-semibold text-base glow-blue hover:glow-blue-sm transition-all duration-300 v2-ease-out active:scale-[0.97]"
                    >
                      <span>Start Building</span>
                      <span className="w-8 h-8 rounded-full bg-primary-foreground/15 flex items-center justify-center transition-transform duration-300 group-hover:translate-x-0.5">
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </Link>
                    <Link
                      href="/scan"
                      className="inline-flex items-center justify-center h-12 px-7 rounded-full border border-primary/25 bg-background/85 font-semibold text-base hover:border-primary/45 hover:bg-primary/5 hover:text-primary transition-all duration-300 v2-ease-out active:scale-[0.97]"
                    >
                      Run PQC System Scan
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>

        <SiteFooter />
      </div>
    </LenisShell>
  );
}

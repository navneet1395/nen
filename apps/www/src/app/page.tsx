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
import { AsciiDecode } from "@/components/v2/ascii-decode";
import { AmbientWildlifeBackdrop } from "@/components/v2/ascii-wildlife-backdrop";
import { IsometricCryptoDiagrams } from "@/components/v2/isometric-crypto-diagrams";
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
    num: "01",
    icon: FileWarning,
    title: "Logs & observability",
    body: "Request and response bodies in your logging pipeline stay ciphertext. No plaintext PII, PHI, or prompts ever sit in a log index.",
  },
  {
    num: "02",
    icon: Database,
    title: "Databases & queues",
    body: "Payloads you choose not to decrypt rest as ciphertext. ML-KEM key exchange shields stored data against harvest-now-decrypt-later collection.",
  },
  {
    num: "03",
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
    tag: "PCI / SOC 2",
    icon: Landmark,
    title: "FinTech & Banking",
    body: "Keep transaction payloads as ciphertext past TLS termination through logs, proxies, and stores. Protect recorded traffic against future quantum decryption.",
  },
  {
    tag: "HIPAA",
    icon: Stethoscope,
    title: "Healthcare",
    body: "Keep ePHI encrypted from the device to the single service that needs it. Shrink the plaintext surface your compliance auditor reviews.",
  },
  {
    tag: "AI / LLM",
    icon: Building2,
    title: "AI Platforms",
    body: "Encrypt prompts and streamed responses across your own infrastructure with encrypted SSE streams.",
  },
] as const;

const FEATURE_CARDS = [
  {
    tag: "FIPS 203",
    icon: Shield,
    title: "Post-quantum key exchange",
    body: "ML-KEM-768 drives the handshake with opt-in ML-DSA-65 (FIPS 204) identity. Recorded ciphertext resists harvest-now-decrypt-later attacks.",
  },
  {
    tag: "< 1.4× WIRE",
    icon: Zap,
    title: "Base64 wire format",
    body: "The Wasm core emits base64 directly. Wire overhead stays under 1.4x raw bytes rather than ~4.9x number-array encoding.",
  },
  {
    tag: "STRICT HMAC",
    icon: Layers,
    title: "Mandatory per-request HMAC",
    body: "Every request carries an HMAC-SHA256 signature over METHOD, PATH, TIMESTAMP, and NONCE. Mandatory verification closes auth-downgrade paths.",
  },
  {
    tag: "EDGE READY",
    icon: Database,
    title: "Edge-ready sessions",
    body: "SessionStore supports in-memory, Redis, and REST-based Upstash backends for stateless scaling across Workers and Edge runtimes.",
  },
  {
    tag: "SSE STREAM",
    icon: Code2,
    title: "Encrypted SSE streaming",
    body: "nenStream encrypts every chunk with ChaCha20-Poly1305 and an XOR-counter nonce, decrypting tokens cleanly as they arrive.",
  },
  {
    tag: "10 LINES",
    icon: ArrowRight,
    title: "Drop-in integration",
    body: "Combine withNen middleware and nenFetch in Next.js App Router. Move from npx create-nen-app to a live handshake in ten lines.",
  },
] as const;

function SectionEyebrow({ index, label }: { index: string; label: string }) {
  return (
    <div className="inline-flex items-center gap-3 mb-5">
      <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary">
        {index} / {label}
      </span>
      <span className="h-px w-12 bg-gradient-to-r from-primary/45 to-transparent" />
    </div>
  );
}

export default function Home() {
  return (
    <LenisShell
      className={`${geistMono.variable} v2-stage relative flex flex-col min-h-screen text-foreground selection:bg-primary/25`}
    >
      {/* Layered atmospheric gradient wash (deep obsidian-ice / porcelain-ice) */}
      <div aria-hidden="true" className="v2-atmosphere" />

      {/* Center-masked crisp vector wildlife framing margins (zero canvas lag) */}
      <AmbientWildlifeBackdrop />

      <div className="relative z-10 flex flex-col min-h-screen">
        <SiteHeader />

        <main className="flex-1 flex flex-col w-full overflow-x-clip items-center">
          {/* ───────────────────────── Hero ───────────────────────── */}
          <V2HeroStage />

          {/* ───────── Crisp Zero-Lag Isometric Carrier Hairline Divider ───────── */}
          <div
            aria-hidden="true"
            className="w-full max-w-5xl mx-auto px-6 mt-2 mb-4"
          >
            <svg viewBox="0 0 1000 32" className="w-full h-8 text-primary/45" fill="none">
              <line x1="0" y1="16" x2="360" y2="16" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1" />
              <polyline
                points="360,16 392,16 406,6 420,26 434,10 448,22 462,16 538,16 552,26 566,6 580,22 594,12 608,16 640,16"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <line x1="640" y1="16" x2="1000" y2="16" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1" />
              <circle cx="500" cy="16" r="3" fill="currentColor" fillOpacity="0.7" />
              <rect x="492" y="8" width="16" height="16" rx="2" stroke="currentColor" strokeOpacity="0.35" strokeWidth="0.9" transform="rotate(45 500 16)" />
            </svg>
          </div>

          {/* ─────────────────── 01 / The problem ─────────────────── */}
          <section className="w-full relative py-24 md:py-32">
            <div className="max-w-6xl mx-auto px-6 relative z-10 space-y-14">
              <div className="v2-reading-scrim py-4 grid lg:grid-cols-12 gap-8 items-end">
                <div className="lg:col-span-7">
                  <SectionEyebrow index="01" label="The Gap Nobody Guards" />
                  <AsciiDecode preset="decode" duration="fast" lazy revealOnHydrate>
                    <h2 className="text-3xl md:text-5xl font-bold tracking-[-0.03em] leading-[1.06] text-balance">
                      TLS did its job. Then it handed off{" "}
                      <span className="gradient-text">your plaintext.</span>
                    </h2>
                  </AsciiDecode>
                </div>
                <div className="lg:col-span-5 lg:pb-1 space-y-4">
                  <p className="text-sm md:text-base text-muted-foreground leading-[1.65] text-pretty">
                    TLS encrypts the channel and stops at termination — the load
                    balancer, CDN edge, or serverless runtime. Beyond that point,
                    your payload travels in the clear. That boundary marks where
                    TLS ends and Nen begins.
                  </p>
                  <Link
                    href="/why-not-cloudflare"
                    className="group inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.14em] text-primary hover:opacity-85 transition-opacity"
                  >
                    <span>TLS + Nen, explained</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                  </Link>
                </div>
              </div>

              <div className="grid md:grid-cols-3 gap-6">
                {PROBLEM_CARDS.map(({ num, icon: Icon, title, body }) => (
                  <div
                    key={title}
                    className="rounded-[1.75rem] p-1.5 v2-bezel-shell hover:-translate-y-1"
                  >
                    <article className="h-full rounded-[calc(1.75rem-0.375rem)] v2-bezel-core p-6 md:p-7 flex flex-col">
                      <div className="flex items-center justify-between mb-6">
                        <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-mono text-muted-foreground/75 tabular-nums">
                          {num}
                        </span>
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

          <div className="max-w-6xl w-full px-6">
            <div className="v2-section-rule" />
          </div>

          {/* ─────────────── 02 / The fix ─────────────── */}
          <section className="w-full py-24 md:py-32 relative">
            <div className="mx-auto px-6 max-w-6xl space-y-14">
              <div className="v2-reading-scrim py-4 text-center max-w-3xl mx-auto">
                <SectionEyebrow index="02" label="Integration" />
                <AsciiDecode preset="terminal" duration="fast" lazy revealOnHydrate>
                  <h2 className="text-3xl md:text-5xl font-bold tracking-[-0.03em] leading-[1.06] mb-5 text-balance">
                    You already wrote{" "}
                    <span className="gradient-text">90% of this</span>
                  </h2>
                </AsciiDecode>
                <p className="text-sm md:text-base text-muted-foreground leading-[1.65] max-w-[60ch] mx-auto">
                  Swap{" "}
                  <code className="text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded text-xs font-mono">
                    fetch
                  </code>{" "}
                  for{" "}
                  <code className="text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded text-xs font-mono">
                    nenFetch
                  </code>{" "}
                  on the client. Wrap your route with{" "}
                  <code className="text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded text-xs font-mono">
                    withNen
                  </code>{" "}
                  on the server. Handshakes, key rotation, HMAC checks, and
                  replay defense run underneath.
                </p>
              </div>

              <div className="grid md:grid-cols-2 gap-6 items-stretch">
                <div className="rounded-[1.75rem] p-1.5 v2-bezel-shell">
                  <div className="h-full rounded-[calc(1.75rem-0.375rem)] v2-bezel-core p-6 md:p-7 flex flex-col">
                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-border/60">
                      <span className="inline-flex items-center gap-2 text-xs text-primary uppercase tracking-[0.16em] font-mono font-semibold">
                        <span className="h-2 w-2 rounded-full bg-primary/70" />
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

                <div className="rounded-[1.75rem] p-1.5 v2-bezel-shell">
                  <div className="h-full rounded-[calc(1.75rem-0.375rem)] v2-bezel-core p-6 md:p-7 flex flex-col">
                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-border/60">
                      <span className="inline-flex items-center gap-2 text-xs text-primary uppercase tracking-[0.16em] font-mono font-semibold">
                        <span className="h-2 w-2 rounded-full bg-emerald-500/80" />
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

              {/* Refined hairline check strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-border/70 divide-y lg:divide-y-0 lg:divide-x divide-border/70 v2-reading-scrim">
                {DX_CHECKS.map((feature) => (
                  <span
                    key={feature}
                    className="py-4 px-5 inline-flex items-center justify-center gap-2 text-xs font-mono text-foreground/80"
                  >
                    <Check className="w-3.5 h-3.5 text-primary shrink-0" />{" "}
                    {feature}
                  </span>
                ))}
              </div>
            </div>
          </section>

          <div className="max-w-6xl w-full px-6">
            <div className="v2-section-rule" />
          </div>

          {/* ─────── 03 / System Scan, SBOM/CBOM/QBOM/HSM & Discovery ─────── */}
          <CryptoDiscoverySection />

          <div className="max-w-6xl w-full px-6">
            <div className="v2-section-rule" />
          </div>

          {/* ─────────────── 04 / Honest trust boundary ─────────────── */}
          <section className="w-full relative py-24 md:py-32">
            <div className="mx-auto px-6 max-w-6xl relative z-10 space-y-12">
              <div className="v2-reading-scrim py-4 grid lg:grid-cols-12 gap-8 items-end">
                <div className="lg:col-span-6">
                  <SectionEyebrow index="04" label="Trust Boundary" />
                  <AsciiDecode preset="decode" duration="fast" lazy revealOnHydrate>
                    <h2 className="text-3xl md:text-5xl font-bold tracking-[-0.03em] leading-[1.06]">
                      No overclaims.{" "}
                      <span className="gradient-text">Ever.</span>
                    </h2>
                  </AsciiDecode>
                </div>
                <div className="lg:col-span-6 lg:pb-1">
                  <p className="text-sm md:text-base text-muted-foreground leading-[1.65]">
                    <strong className="text-foreground font-semibold">
                      Everything between the two Nen endpoints sees only
                      ciphertext.
                    </strong>{" "}
                    The two endpoints hold plaintext by design, because one side
                    writes the data and the other processes it. You choose where
                    those endpoints sit — pushing trust inward past CDNs, edge
                    workers, load balancers, and logs.
                  </p>
                </div>
              </div>

              <div className="rounded-[2rem] p-2 v2-bezel-shell">
                <div className="rounded-[calc(2rem-0.5rem)] v2-bezel-core overflow-hidden p-4 sm:p-6">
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
              </div>

              {/* Interactive Isometric Line Cutaway Diagrams (zero canvas lag) */}
              <IsometricCryptoDiagrams />

              <div className="flex items-start gap-3 max-w-3xl border-l-2 border-primary/45 pl-4 py-1 text-sm text-muted-foreground v2-reading-scrim">
                <Lock className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <p>
                  What we never claim: &ldquo;even a compromised terminating
                  server sees only ciphertext.&rdquo; The terminating API
                  decrypts by design. Read the{" "}
                  <Link
                    href="/docs/threat-model"
                    className="text-primary hover:underline underline-offset-4"
                  >
                    full threat model
                  </Link>{" "}
                  for exact scope and guarantees.
                </p>
              </div>
            </div>
          </section>

          <div className="max-w-6xl w-full px-6">
            <div className="v2-section-rule" />
          </div>

          {/* ─────────────── 05 / Under the hood & Benchmarks ─────────────── */}
          <section id="demo" className="w-full py-24 md:py-32 relative">
            <div className="px-6 max-w-6xl mx-auto space-y-14">
              <div className="v2-reading-scrim py-4 text-center max-w-3xl mx-auto">
                <SectionEyebrow index="05" label="Under the Hood" />
                <AsciiDecode preset="decode" duration="fast" lazy revealOnHydrate>
                  <h2 className="text-3xl md:text-5xl font-bold tracking-[-0.03em] leading-[1.06] mb-5">
                    What that one line{" "}
                    <span className="gradient-text">actually does</span>
                  </h2>
                </AsciiDecode>
                <p className="text-sm md:text-base text-muted-foreground leading-[1.65] max-w-[60ch] mx-auto">
                  Behind{" "}
                  <code className="text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded text-xs font-mono">
                    nenFetch
                  </code>{" "}
                  runs a full post-quantum handshake: ML-KEM key encapsulation,
                  optional ML-DSA identity signatures, and ChaCha20-Poly1305
                  sessions. Step through the exchange below.
                </p>
              </div>

              <div className="rounded-[2rem] p-2 v2-bezel-shell">
                <div className="rounded-[calc(2rem-0.5rem)] v2-bezel-core overflow-hidden">
                  <InteractiveDemo />
                </div>
              </div>
            </div>
          </section>

          <div className="w-full relative z-10 border-y border-border/50 bg-background/55 dark:bg-[#05080f]/65">
            <BenchmarksDashboard />
          </div>

          {/* ─────────────── 06 / AI wedge teaser ─────────────── */}
          <section className="w-full relative py-24 md:py-32">
            <div className="px-6 max-w-6xl mx-auto grid lg:grid-cols-12 gap-12 items-center relative z-10">
              <div className="lg:col-span-6 v2-reading-scrim py-4 space-y-5">
                <SectionEyebrow index="06" label="Secure AI" />
                <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold tracking-[-0.03em] leading-[1.06]">
                  Encrypt LLM prompts{" "}
                  <span className="gradient-text">across your own stack</span>
                </h2>
                <p className="text-sm md:text-base text-muted-foreground leading-[1.65]">
                  AI apps pass prompts, PHI, legal context, and financial
                  records through many internal hops. Nen keeps prompts and
                  streamed tokens as ciphertext from the browser to the backend
                  service calling the model.
                </p>
                <p className="text-sm text-muted-foreground border-l-2 border-primary/40 pl-4 py-0.5">
                  Honest scope: this hides prompts from <em>your</em> edge,
                  logs, and proxies. It does{" "}
                  <strong className="text-foreground">not</strong> hide them
                  from the model provider, which decrypts to run inference.
                </p>
                <div className="pt-2">
                  <Link
                    href="/ai"
                    className="group inline-flex items-center gap-3 h-11 pl-5 pr-2 rounded-full border border-primary/25 bg-background/75 text-sm font-semibold hover:border-primary/45 hover:text-primary transition-all duration-300 v2-ease-out active:scale-[0.98]"
                  >
                    <span>Explore Secure AI</span>
                    <span className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center transition-transform duration-300 group-hover:translate-x-0.5">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-6 rounded-[2rem] p-2 v2-bezel-shell">
                <div className="rounded-[calc(2rem-0.5rem)] v2-bezel-core p-6 md:p-8 font-mono text-xs sm:text-sm text-muted-foreground">
                  <div className="flex items-center justify-between pb-4 mb-5 border-b border-border/60">
                    <span className="text-[11px] uppercase tracking-[0.16em] text-primary">
                      @withnen/ai
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[10px] text-emerald-600 dark:text-emerald-400">
                      <Zap className="w-3 h-3" /> Encrypted SSE
                    </span>
                  </div>
                  <pre className="whitespace-pre-wrap leading-relaxed text-foreground/85">{`const ai = createSecureOpenAI({ /* ... */ });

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

          <div className="max-w-6xl w-full px-6">
            <div className="v2-section-rule" />
          </div>

          {/* ─────────────── 07 / Who reaches for this ─────────────── */}
          <section className="w-full py-24 md:py-32 relative">
            <div className="max-w-6xl mx-auto px-6 space-y-14">
              <div className="v2-reading-scrim py-4 text-center max-w-3xl mx-auto">
                <SectionEyebrow index="07" label="Teams" />
                <h2 className="text-3xl md:text-5xl font-bold tracking-[-0.03em] mb-4">
                  Who reaches for <span className="gradient-text">this</span>
                </h2>
                <p className="text-sm md:text-base text-muted-foreground leading-[1.65]">
                  Security and platform teams at fintech, healthcare, and AI
                  organizations answering PQC-readiness audits who need working
                  code and verifiable architecture proof.
                </p>
              </div>

              <div className="grid md:grid-cols-3 gap-6">
                {AUDIENCE_CARDS.map(({ tag, icon: Icon, title, body }) => (
                  <div
                    key={title}
                    className="rounded-[1.75rem] p-1.5 v2-bezel-shell hover:-translate-y-1"
                  >
                    <article className="h-full rounded-[calc(1.75rem-0.375rem)] v2-bezel-core p-6 md:p-7 flex flex-col">
                      <div className="flex items-center justify-between mb-6">
                        <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-primary/80 border border-primary/20 bg-primary/5 rounded-full px-2.5 py-0.5">
                          {tag}
                        </span>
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

          <div className="max-w-6xl w-full px-6">
            <div className="v2-section-rule" />
          </div>

          {/* ─────────────── 08 / Feature grid ─────────────── */}
          <section className="w-full py-24 md:py-32 relative">
            <div className="max-w-6xl mx-auto px-6 space-y-14">
              <div className="v2-reading-scrim py-4 text-center max-w-2xl mx-auto">
                <SectionEyebrow index="08" label="Protocol Capabilities" />
                <h2 className="text-3xl md:text-5xl font-bold tracking-[-0.03em]">
                  <span className="gradient-text">Built for production</span>
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {FEATURE_CARDS.map(({ tag, icon: Icon, title, body }) => (
                  <div
                    key={title}
                    className="rounded-[1.6rem] p-1.5 v2-bezel-shell hover:-translate-y-1"
                  >
                    <div className="h-full rounded-[calc(1.6rem-0.375rem)] v2-bezel-core p-6 flex flex-col">
                      <div className="flex items-center justify-between mb-5">
                        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/15 text-primary">
                          <Icon className="w-4.5 h-4.5" />
                        </div>
                        <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-muted-foreground">
                          {tag}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold mb-2 text-foreground">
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
            <div className="max-w-5xl mx-auto px-6 relative z-10">
              <div className="rounded-[2.25rem] p-2 v2-bezel-shell">
                <div className="relative overflow-hidden rounded-[calc(2.25rem-0.5rem)] v2-bezel-core px-6 py-16 md:px-14 md:py-24 text-center">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 v2-hero-spotlight opacity-90"
                  />
                  <AsciiDecode
                    preset="decode"
                    duration="fast"
                    lazy
                    revealOnHydrate
                    className="relative z-10"
                  >
                    <h2 className="text-3xl md:text-5xl lg:text-6xl font-bold tracking-[-0.03em] leading-[1.05] mb-6 text-balance">
                      Keep TLS. Add the part{" "}
                      <span className="gradient-text-hero glow-text">
                        it can&apos;t reach.
                      </span>
                    </h2>
                    <p className="text-sm md:text-base text-muted-foreground max-w-xl mx-auto mb-10 leading-[1.65]">
                      The free SDK protects your payloads. The system scanner
                      exports your CBOM baseline. Our discovery work prepares
                      your full infrastructure for post-quantum migration.
                    </p>
                  </AsciiDecode>

                  <div className="flex flex-col sm:flex-row gap-4 justify-center relative z-10">
                    <Link
                      href="/docs/quickstart"
                      className="group inline-flex items-center justify-center gap-3 h-12 pl-6 pr-2.5 rounded-full bg-primary text-primary-foreground font-semibold text-sm sm:text-base glow-blue hover:glow-blue-sm transition-all duration-300 v2-ease-out active:scale-[0.98]"
                    >
                      <span>Start Building</span>
                      <span className="w-8 h-8 rounded-full bg-primary-foreground/15 flex items-center justify-center transition-transform duration-300 group-hover:translate-x-0.5">
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </Link>
                    <Link
                      href="/scan"
                      className="inline-flex items-center justify-center h-12 px-7 rounded-full border border-primary/25 bg-background/75 font-semibold text-sm sm:text-base hover:border-primary/45 hover:bg-primary/5 hover:text-primary transition-all duration-300 v2-ease-out active:scale-[0.98]"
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

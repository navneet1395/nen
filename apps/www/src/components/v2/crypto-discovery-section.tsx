import Link from "next/link";
import {
  ArrowRight,
  Cpu,
  FileJson2,
  FileSearch,
  KeyRound,
  Network,
  PackageSearch,
  Radar,
  Route,
  ScanSearch,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { AsciiDecode } from "./ascii-decode";

const BOM_WORKSTREAMS = [
  {
    icon: FileJson2,
    code: "CBOM",
    title: "Cryptographic Bill of Materials",
    status: "Live now",
    statusTone:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    live: true,
    body: "Automated CycloneDX 1.5 JSON and PDF readiness reports from /scan and our withnen-scan CI action. Tracks negotiated TLS groups, certificates, and plaintext exposure findings.",
  },
  {
    icon: PackageSearch,
    code: "SBOM",
    title: "Software Bill of Materials",
    status: "Active work",
    statusTone: "border-primary/25 bg-primary/10 text-primary",
    live: false,
    body: "Linking packages, libraries, and runtime dependencies to crypto-bearing components so security teams trace every algorithm back to the software that ships it.",
  },
  {
    icon: Radar,
    code: "QBOM",
    title: "Quantum Bill of Materials",
    status: "In progress",
    statusTone:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    live: false,
    body: "Quantum-risk classification mapping classical primitives against Shor and Grover exposure, tracking hybrid X25519MLKEM768 readiness and phased remediation priority.",
  },
  {
    icon: Cpu,
    code: "HSM",
    title: "Hardware Security Modules",
    status: "Active work",
    statusTone: "border-primary/25 bg-primary/10 text-primary",
    live: false,
    body: "HSM and KMS key-custody assessments, root-key lifecycle reviews, PKCS#11/cloud integration architecture, and post-quantum firmware readiness reporting.",
  },
] as const;

const DISCOVERY_SCOPE = [
  {
    num: "01",
    icon: ScanSearch,
    title: "IT infrastructure cryptographic discovery",
    body: "Conduct cryptographic discovery and security assessments across IT infrastructure — spanning APIs, microservices, cloud edges, internal hosts, and CI pipelines.",
  },
  {
    num: "02",
    icon: KeyRound,
    title: "Classical algorithm identification",
    body: "Identify existing encryption algorithms such as RSA, ECC, and Diffie-Hellman, along with key sizes, cipher suites, signing algorithms, and hash dependencies.",
  },
  {
    num: "03",
    icon: FileSearch,
    title: "Living CBOM inventories",
    body: "Develop and maintain cryptographic inventories (CBOM) in CycloneDX 1.5 format so engineering, GRC, and audit teams keep an accurate record over time.",
  },
  {
    num: "04",
    icon: Network,
    title: "Certificates, TLS, SSH, VPN & PKI audits",
    body: "Assess security configurations, digital certificates, TLS, SSH, VPN, and PKI hierarchies — surfacing weak parameters, expiring chains, and plaintext gaps.",
  },
  {
    num: "05",
    icon: Route,
    title: "PQC migration planning & pilot testing",
    body: "Support Post-Quantum Cryptography migration planning and pilot testing with phased rollout blueprints, hybrid X25519 + ML-KEM-768 validation, and pilot reports.",
  },
] as const;

export function CryptoDiscoverySection() {
  return (
    <section
      id="system-scan"
      className="w-full relative py-24 md:py-32"
    >
      <div className="max-w-6xl mx-auto px-6 relative z-10 space-y-14">
        {/* Asymmetric open editorial split header (no opaque box) */}
        <div className="relative v2-reading-scrim py-4">
          <div className="grid lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-7">
              <div className="flex items-center gap-3 mb-5">
                <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary">
                  03 / Discovery &amp; Reports
                </span>
                <span className="h-px flex-1 max-w-20 bg-gradient-to-r from-primary/40 to-transparent" />
              </div>
              <AsciiDecode preset="decode" duration="fast" lazy revealOnHydrate>
                <h2 className="text-3xl md:text-5xl font-bold tracking-[-0.03em] leading-[1.06] text-balance">
                  Scan your stack. Build{" "}
                  <span className="gradient-text">
                    SBOM, CBOM, QBOM &amp; HSM
                  </span>{" "}
                  reports.
                </h2>
              </AsciiDecode>
            </div>

            <div className="lg:col-span-5 space-y-5 lg:pb-1">
              <p className="text-sm md:text-base text-muted-foreground leading-[1.65] text-pretty">
                Run our live TLS 1.3 and API exposure scanner today for instant
                CycloneDX 1.5 CBOM and PDF reports. Alongside it, we are
                actively building and delivering full-infrastructure discovery,
                hardware custody reviews, and post-quantum reporting workflows.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/scan"
                  className="group inline-flex items-center gap-2.5 h-10 pl-5 pr-2 rounded-full bg-primary text-primary-foreground text-xs font-semibold glow-blue-sm hover:glow-blue transition-all duration-300 v2-ease-out active:scale-[0.98]"
                >
                  <span>Run System Scan</span>
                  <span className="w-6 h-6 rounded-full bg-primary-foreground/15 flex items-center justify-center transition-transform duration-300 group-hover:translate-x-0.5">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </Link>
                <Link
                  href="/pqc-migration"
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-border/80 bg-background/70 text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary transition-colors duration-200"
                >
                  Plan Migration &amp; Pilots
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Card BOM & HSM Workstream Grid (subtle depth elevation) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
          {BOM_WORKSTREAMS.map(
            ({ icon: Icon, code, title, status, statusTone, live, body }) => (
              <div
                key={code}
                className="rounded-[1.75rem] p-1.5 v2-bezel-shell hover:-translate-y-1 flex"
              >
                <article className="w-full rounded-[calc(1.75rem-0.375rem)] v2-bezel-core p-5 flex flex-col">
                  <div className="flex items-center justify-between gap-2 mb-5">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                        live
                          ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400"
                          : "bg-primary/10 border-primary/20 text-primary"
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-medium ${statusTone}`}
                    >
                      {live && (
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      )}
                      {status}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-1.5">
                    {code}
                  </div>
                  <h3 className="text-[15px] font-semibold text-foreground mb-2.5 leading-snug">
                    {title}
                  </h3>
                  <p className="text-muted-foreground text-[13px] leading-relaxed flex-1">
                    {body}
                  </p>
                </article>
              </div>
            ),
          )}
        </div>

        {/* Monumental Hairline Ledger Panel for the 5 Assessment Capabilities */}
        <div className="rounded-[2rem] p-2 v2-bezel-shell">
          <div className="rounded-[calc(2rem-0.5rem)] v2-bezel-core overflow-hidden">
            {/* Panel Header */}
            <div className="px-6 py-6 md:px-8 border-b border-border/70 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-muted/15">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 border border-primary/20 text-primary">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-primary">
                    Assessment &amp; Engineering Scope
                  </p>
                  <h3 className="text-lg md:text-xl font-semibold tracking-tight text-foreground">
                    Cryptographic discovery across your infrastructure
                  </h3>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background/70 px-3 py-1 text-[11px] font-mono text-muted-foreground whitespace-nowrap w-fit">
                <Terminal className="w-3.5 h-3.5 text-primary" />
                Live /scan · CI Action · Advisory
              </span>
            </div>

            {/* Clean Hairline Ledger Rows (zero nested floating boxes) */}
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 border-border/60">
              {DISCOVERY_SCOPE.map(({ num, icon: Icon, title, body }, idx) => (
                <div
                  key={num}
                  className={`group p-6 md:px-8 md:py-7 flex items-start gap-4 transition-colors duration-300 hover:bg-primary/[0.035] ${
                    idx < 4 ? "md:border-b md:border-border/60" : ""
                  } ${idx % 2 === 0 ? "md:border-r md:border-border/60" : ""}`}
                >
                  <div className="flex flex-col items-center gap-2 shrink-0 pt-0.5">
                    <span className="text-[11px] font-mono text-primary/80 tabular-nums">
                      {num}
                    </span>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 border border-primary/15 text-primary transition-transform duration-300 group-hover:scale-105">
                      <Icon className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <h4 className="text-[15px] font-semibold text-foreground leading-snug">
                      {title}
                    </h4>
                    <p className="text-[13px] text-muted-foreground leading-relaxed">
                      {body}
                    </p>
                  </div>
                </div>
              ))}

              {/* Final ledger slot: Honest Scope Clarity + CTAs */}
              <div className="p-6 md:px-8 md:py-7 bg-primary/[0.04] flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-primary">
                    Honest Scope Boundary
                  </p>
                  <p className="text-[13px] text-foreground/85 leading-relaxed">
                    Our browser scanner probes live TLS 1.3{" "}
                    <code className="font-mono text-primary">
                      X25519MLKEM768
                    </code>{" "}
                    endpoints, OpenAPI specs, and logs immediately. Deeper SSH,
                    VPN, PKI, HSM, SBOM, and QBOM reports run as part of our
                    ongoing engineering and migration assessments.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/scan"
                    className="inline-flex items-center gap-2 text-xs font-semibold text-primary hover:underline underline-offset-4"
                  >
                    Open Live Scanner <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <span className="text-border">·</span>
                  <Link
                    href="/pqc-migration"
                    className="inline-flex items-center gap-2 text-xs font-semibold text-foreground/80 hover:text-primary transition-colors"
                  >
                    Request Full Report Package
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

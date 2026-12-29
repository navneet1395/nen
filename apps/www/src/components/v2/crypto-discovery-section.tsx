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
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    body: "Automated CycloneDX 1.5 JSON and PDF readiness reports from /scan and our withnen-scan CI action. Tracks negotiated TLS groups, certificates, and plaintext exposure findings.",
  },
  {
    icon: PackageSearch,
    code: "SBOM",
    title: "Software Bill of Materials",
    status: "Active work",
    statusTone:
      "border-primary/30 bg-primary/10 text-primary",
    body: "Linking packages, libraries, and runtime dependencies to crypto-bearing components so security teams trace every algorithm back to the software that ships it.",
  },
  {
    icon: Radar,
    code: "QBOM",
    title: "Quantum Bill of Materials",
    status: "In progress",
    statusTone:
      "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
    body: "Quantum-risk classification mapping classical primitives against Shor and Grover exposure, tracking hybrid X25519MLKEM768 readiness and phased remediation priority.",
  },
  {
    icon: Cpu,
    code: "HSM",
    title: "Hardware Security Modules",
    status: "Active work",
    statusTone:
      "border-primary/30 bg-primary/10 text-primary",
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
      className="w-full relative py-20 md:py-28"
    >
      <div className="max-w-5xl mx-auto px-6 relative z-10 space-y-12">
        <AsciiDecode preset="decode" duration="fast" lazy revealOnHydrate>
          <div className="text-center rounded-3xl bg-background/75 px-6 py-8 border border-border/50">
            <div
              data-ascii="fade"
              className="inline-flex items-center rounded-full border border-primary/25 px-4 py-1.5 text-xs font-mono uppercase tracking-[0.14em] bg-background/85 text-primary mb-5"
            >
              <ShieldCheck className="w-3.5 h-3.5 mr-1.5" /> System Scan &amp;
              Cryptographic Discovery
            </div>
            <h2 className="text-3xl md:text-5xl font-bold tracking-tight mb-5 text-balance">
              Scan your stack. Build your{" "}
              <span className="gradient-text">SBOM, CBOM, QBOM &amp; HSM</span>{" "}
              reports.
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed text-pretty">
              Run our live TLS 1.3 and API exposure scanner today for instant
              CycloneDX 1.5 CBOM and PDF reports. Beyond automated scanning, we
              are actively building and delivering full-infrastructure discovery,
              hardware custody reviews, and post-quantum reporting workflows.
            </p>
          </div>
        </AsciiDecode>

        {/* 4-Card BOM & HSM Workstream Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {BOM_WORKSTREAMS.map(
            ({ icon: Icon, code, title, status, statusTone, body }) => (
              <div
                key={code}
                className="rounded-[1.6rem] p-1.5 v2-bezel-shell transition-transform duration-300 v2-ease-out hover:-translate-y-0.5"
              >
                <article className="h-full rounded-[calc(1.6rem-0.375rem)] v2-bezel-core p-5 flex flex-col">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-medium ${statusTone}`}
                    >
                      {status}
                    </span>
                  </div>
                  <div className="text-xs font-mono uppercase tracking-[0.16em] text-primary mb-1">
                    {code}
                  </div>
                  <h3 className="text-base font-semibold text-foreground mb-2 leading-snug">
                    {title}
                  </h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    {body}
                  </p>
                </article>
              </div>
            ),
          )}
        </div>

        {/* 5-Point Discovery & Assessment Scope Panel */}
        <div className="rounded-[2rem] p-1.5 sm:p-2 v2-bezel-shell">
          <div className="rounded-[calc(2rem-0.5rem)] v2-bezel-core p-6 md:p-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 mb-6 border-b border-border/70">
              <div>
                <p className="text-xs font-mono uppercase tracking-[0.16em] text-primary mb-2">
                  Assessment &amp; Engineering Scope
                </p>
                <h3 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
                  What our discovery &amp; reporting work covers
                </h3>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-3 py-1 text-[11px] font-mono text-muted-foreground whitespace-nowrap">
                <Terminal className="w-3.5 h-3.5 text-primary" />
                Live /scan + CI Action + Advisory
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {DISCOVERY_SCOPE.map(({ num, icon: Icon, title, body }) => (
                <div
                  key={num}
                  className="rounded-2xl border border-border/70 bg-muted/20 p-5 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 border border-primary/20 text-primary">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-mono text-muted-foreground/80">
                      {num}
                    </span>
                  </div>
                  <h4 className="text-sm font-semibold text-foreground leading-snug">
                    {title}
                  </h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {body}
                  </p>
                </div>
              ))}

              {/* Sixth slot: Honest summary & quick CTA */}
              <div className="rounded-2xl border border-primary/25 bg-primary/5 p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-primary">
                    Scope clarity
                  </p>
                  <p className="text-xs text-foreground/85 leading-relaxed">
                    Our browser scanner probes live TLS 1.3{" "}
                    <code className="font-mono text-primary">
                      X25519MLKEM768
                    </code>{" "}
                    endpoints, OpenAPI specs, and logs immediately. Deeper SSH,
                    VPN, PKI, HSM, SBOM, and QBOM reports run as part of our
                    ongoing engineering and migration assessments.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/scan"
                    className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
                  >
                    Run System Scan
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    href="/pqc-migration"
                    className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-background/85 px-4 py-2 text-xs font-semibold text-foreground hover:border-primary/50 hover:text-primary transition-colors"
                  >
                    Request Reports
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

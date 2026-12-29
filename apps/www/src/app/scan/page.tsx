import type { Metadata } from "next";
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
} from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { ScanWorkbench } from "@/components/scan-workbench";
import { buttonVariants } from "@/components/ui/button";

const SCAN_URL = "https://withnen.com/scan";

export const metadata: Metadata = {
  title: "Post-Quantum System Scanner, CBOM, SBOM, QBOM & HSM Discovery",
  description:
    "Check TLS 1.3, X25519MLKEM768 key exchange, OpenAPI specs, and API logs for plaintext risk. Export CycloneDX 1.5 CBOM and PDF reports, and explore our SBOM, QBOM, HSM, PKI, and PQC migration assessment work.",
  alternates: {
    canonical: SCAN_URL,
  },
  openGraph: {
    title: "Post-Quantum System Scanner & CBOM / SBOM / QBOM / HSM Reports | Nen",
    description:
      "Probe live HTTPS endpoints for FIPS 203 X25519MLKEM768 support, export CycloneDX 1.5 CBOM reports, and review our full cryptographic discovery and PQC migration scope.",
    url: SCAN_URL,
    type: "website",
  },
};

const SCAN_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Nen Post-Quantum Readiness Scanner",
  url: SCAN_URL,
  applicationCategory: "SecurityApplication",
  operatingSystem: "Web",
  description:
    "Free scanner that probes TLS 1.3 X25519MLKEM768 key exchange, finds plaintext sensitive fields in OpenAPI specs and logs, and exports CycloneDX 1.5 CBOM and PDF reports.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  publisher: {
    "@type": "Organization",
    name: "Nen",
    url: "https://withnen.com",
  },
};

const REPORT_TYPES = [
  {
    icon: FileJson2,
    label: "CBOM · Live now",
    title: "Cryptographic Bill of Materials",
    body: "Automated CycloneDX 1.5 JSON and PDF readiness reports exported right from this workbench and the withnen-scan GitHub Action.",
  },
  {
    icon: PackageSearch,
    label: "SBOM · Active work",
    title: "Software Bill of Materials",
    body: "Dependency and runtime inventories tied to crypto-bearing libraries so teams trace algorithms directly to shipped packages.",
  },
  {
    icon: Radar,
    label: "QBOM · In progress",
    title: "Quantum Bill of Materials",
    body: "Quantum-threat mapping across Shor and Grover exposure tiers, tracking hybrid X25519MLKEM768 coverage and migration priority.",
  },
  {
    icon: Cpu,
    label: "HSM · Active work",
    title: "HSM & Key-Custody Assessments",
    body: "Hardware Security Module reviews covering key lifecycle controls, KMS/HSM integration architecture, and PQC readiness.",
  },
] as const;

const INFRA_CAPABILITIES = [
  {
    icon: ScanSearch,
    title: "IT infrastructure cryptographic discovery",
    body: "Conduct cryptographic discovery and security assessments across IT infrastructure.",
  },
  {
    icon: KeyRound,
    title: "RSA, ECC & Diffie-Hellman inventory",
    body: "Identify existing encryption algorithms such as RSA, ECC and Diffie-Hellman.",
  },
  {
    icon: FileSearch,
    title: "Continuous CBOM maintenance",
    body: "Develop and maintain cryptographic inventories (CBOM) in CycloneDX 1.5 format.",
  },
  {
    icon: Network,
    title: "Certificates, TLS, SSH, VPN & PKI",
    body: "Assess security configurations, digital certificates, TLS, SSH, VPN and PKI.",
  },
  {
    icon: Route,
    title: "PQC migration & pilot testing",
    body: "Support Post-Quantum Cryptography migration planning and pilot testing.",
  },
] as const;

export default function ScanPage() {
  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(SCAN_JSON_LD) }}
      />
      <SiteHeader />

      <main className="flex-1 w-full">
        <section className="w-full py-16 md:py-20 px-4 text-center relative overflow-hidden">
          <div className="absolute top-16 left-1/2 -translate-x-1/2 w-[520px] h-[280px] bg-primary/5 rounded-full blur-[100px] pointer-events-none" />

          <div className="relative z-10 max-w-3xl mx-auto space-y-4">
            <span className="inline-flex items-center rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              FIPS 203 + CycloneDX 1.5 Readiness Check
            </span>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight">
              Check your API{" "}
              <span className="gradient-text">post-quantum readiness.</span>
            </h1>
            <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
              Probe live TLS 1.3 X25519MLKEM768 support, inspect OpenAPI specs
              or logs for plaintext fields, and export CycloneDX 1.5 CBOM and
              PDF readiness reports.
            </p>
            <p className="text-xs text-muted-foreground/80">
              TLS protects the transit channel. Nen adds payload encryption on
              top of TLS so intermediaries see only ciphertext.
            </p>
          </div>
        </section>

        <ScanWorkbench />

        {/* Expanded SBOM / CBOM / QBOM / HSM & Infrastructure Discovery Scope */}
        <section className="w-full border-t border-border/60 py-20 px-4">
          <div className="max-w-6xl mx-auto space-y-12">
            <div className="max-w-3xl">
              <p className="text-xs font-mono uppercase tracking-[0.16em] text-primary mb-2">
                Reports &amp; Ongoing Discovery Work
              </p>
              <h2 className="text-2xl md:text-4xl font-bold tracking-tight mb-4">
                Beyond the browser probe: SBOM, CBOM, QBOM &amp; HSM reporting
              </h2>
              <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
                The interactive workbench above runs live TLS 1.3, OpenAPI, and
                log checks with instant CBOM and PDF output. Alongside it, we
                are actively building and delivering broader cryptographic
                discovery, inventory, and hardware-security assessments across
                full IT estates.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {REPORT_TYPES.map(({ icon: Icon, label, title, body }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-border bg-muted/20 p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Icon className="h-5 w-5 text-primary" />
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                      {label}
                    </span>
                  </div>
                  <h3 className="font-semibold text-foreground">{title}</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {body}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-border bg-muted/15 p-6 md:p-8 space-y-6">
              <h3 className="text-lg md:text-xl font-semibold text-foreground">
                Cryptographic discovery &amp; assessment capabilities
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {INFRA_CAPABILITIES.map(({ icon: Icon, title, body }) => (
                  <div
                    key={title}
                    className="rounded-xl border border-border/70 bg-background/70 p-4 flex items-start gap-3"
                  >
                    <Icon className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-foreground mb-1">
                        {title}
                      </p>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {body}
                      </p>
                    </div>
                  </div>
                ))}
                <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 flex flex-col justify-between gap-3">
                  <p className="text-xs text-foreground/85 leading-relaxed">
                    Need full-estate discovery, custom CBOM/SBOM/QBOM/HSM
                    reports, or a guided PQC pilot?
                  </p>
                  <Link
                    href="/pqc-migration"
                    className={buttonVariants({
                      variant: "default",
                      size: "sm",
                      className: "w-fit",
                    })}
                  >
                    Request Assessment <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

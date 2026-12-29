import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { CodeBlock } from "@/components/code-block";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ArrowRight, Check, Lock, ShieldCheck, Stethoscope } from "lucide-react";

const PAGE_URL = "https://withnen.com/solutions/hipaa-healthtech";

export const metadata: Metadata = {
  title: "HIPAA HealthTech Payload Encryption | Nen",
  description:
    "Keep ePHI as ciphertext past TLS termination across CDN nodes, proxies, and log pipelines using NEN-PROTOCOL-V3, @withnen/seal, and @withnen/gateway. Endpoints hold plaintext by design.",
  keywords: [
    "HIPAA payload encryption",
    "ePHI encryption past TLS",
    "HIPAA 164.312(e)(1) encryption",
    "post-quantum healthcare API",
    "ML-KEM-768 healthcare",
    "TLS + Nen",
  ],
  alternates: {
    canonical: PAGE_URL,
  },
  openGraph: {
    title: "HIPAA HealthTech Payload Encryption | Nen",
    description:
      "TLS protects the channel. Nen keeps ePHI as ciphertext across logs, proxies, and storage using NEN-PROTOCOL-V3.",
    url: PAGE_URL,
    siteName: "Nen",
    type: "website",
  },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  url: PAGE_URL,
  name: "HIPAA HealthTech Payload Encryption",
  description:
    "Keep ePHI as ciphertext past TLS termination across logs, proxies, and storage using NEN-PROTOCOL-V3. Endpoints hold plaintext by design.",
  isPartOf: { "@id": "https://withnen.com/#website" },
  about: { "@id": "https://withnen.com/#software" },
};

export default function HipaaHealthtechPage() {
  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <SiteHeader />

      <main className="flex-1 w-full">
        <section className="w-full py-20 md:py-24 px-4 relative overflow-hidden">
          <div className="max-w-5xl mx-auto text-center relative z-10">
            <div className="inline-flex items-center rounded-full border border-primary/20 px-4 py-1.5 text-xs font-semibold bg-primary/5 text-primary mb-6">
              <Stethoscope className="w-3.5 h-3.5 mr-1.5" /> TLS + Nen for HIPAA HealthTech
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-6 leading-tight">
              Keep ePHI encrypted <span className="gradient-text">past TLS termination</span>
            </h1>
            <p className="text-lg md:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed mb-8">
              TLS protects the network channel. Nen keeps ePHI payloads as ciphertext across CDN nodes, load balancers, log pipelines, and queues using NEN-PROTOCOL-V3.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/scan"
                className={buttonVariants({ variant: "default", size: "lg" })}
              >
                Scan Your API Now <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
              <Link
                href="/pqc-migration"
                className={buttonVariants({ variant: "outline", size: "lg" })}
              >
                Book PQC Migration
              </Link>
            </div>
          </div>
        </section>

        <section className="max-w-5xl mx-auto px-4 pb-16">
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-6 md:p-8 mb-12">
            <h2 className="text-xl font-bold mb-3 flex items-center gap-2">
              <Lock className="w-5 h-5 text-primary" /> Honest trust boundary
            </h2>
            <p className="text-muted-foreground leading-relaxed mb-2">
              Everything between the two Nen endpoints sees only ChaCha20-Poly1305 ciphertext and ML-KEM-768 handshakes.
            </p>
            <p className="text-muted-foreground leading-relaxed">
              Both Nen endpoints hold plaintext by design so your clinical service can process patient records.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 mb-14">
            <Card className="glass shadow-none">
              <CardHeader>
                <CardTitle className="text-lg">Protect logs and proxies</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground leading-relaxed">
                Ingress proxies and observability sinks record base64 ciphertext instead of plaintext patient names, diagnoses, or SSNs.
              </CardContent>
            </Card>

            <Card className="glass shadow-none">
              <CardHeader>
                <CardTitle className="text-lg">Seal ePHI fields at rest</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground leading-relaxed">
                Use sealFields in TypeScript or seal_fields in Python to encrypt ePHI fields before database or queue writes.
              </CardContent>
            </Card>

            <Card className="glass shadow-none">
              <CardHeader>
                <CardTitle className="text-lg">Export HIPAA §164.312(e)(1) proof</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground leading-relaxed">
                Call gateway.audit.export() and issueAttestation() to emit hash-chained logs and signed NEN-ATTESTATION-1 compliance records.
              </CardContent>
            </Card>
          </div>

          <h2 className="text-2xl font-bold tracking-tight mb-4">
            Field-level sealing and audit evidence
          </h2>
          <p className="text-muted-foreground leading-relaxed mb-4">
            Keep routing IDs readable while sealing patient fields to an ML-KEM-768 recipient key.
          </p>

          <CodeBlock>{`import { sealFields } from "@withnen/seal";
import { createNenGateway } from "@withnen/gateway";

const safeRecord = sealFields(
  intakePayload,
  ["patient.ssn", "patient.diagnosis"],
  vaultPublicKey,
);

const gateway = createNenGateway({
  upstream: "http://127.0.0.1:8080",
  license: process.env.NEN_LICENSE,
});

const evidence = gateway.audit?.export();
// evidence.controls maps HIPAA §164.312(e)(1) transmission security`}</CodeBlock>

          <h2 className="text-2xl font-bold tracking-tight mt-12 mb-4">
            Controls your auditor checks
          </h2>
          <ul className="space-y-3 mb-12">
            {[
              "Hybrid X25519 + ML-KEM-768 key exchange with local HKDF-SHA256 derivation.",
              "Mandatory per-request HMAC-SHA256 and 30-second replay window across every HTTP method.",
              "SHA-256 hash-chained audit records with verifyIntegrity() and zero payload logging.",
              "Optional ML-DSA-65 transcript identity for TLS-independent server authentication.",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3">
                <Check className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                <span className="text-muted-foreground">{item}</span>
              </li>
            ))}
          </ul>

          <div className="rounded-2xl border border-border glass-strong p-8 text-center">
            <ShieldCheck className="w-8 h-8 text-primary mx-auto mb-3" />
            <h2 className="text-2xl font-bold mb-3">
              Check your ePHI exposure surface
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto mb-6">
              Scan an OpenAPI spec, log sample, or TLS endpoint to see plaintext fields and generate a CycloneDX CBOM report.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link href="/scan" className={buttonVariants({ variant: "default" })}>
                Open PQC Scanner <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
              <Link href="/pqc-migration" className={buttonVariants({ variant: "outline" })}>
                Schedule Migration Assessment
              </Link>
              <Link href="/docs/gateway" className={buttonVariants({ variant: "outline" })}>
                Read Gateway Docs
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

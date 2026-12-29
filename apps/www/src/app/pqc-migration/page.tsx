import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Shield, Terminal } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { AssessmentForm } from "@/components/assessment-form";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "PQC Migration",
  description:
    "Migrate APIs and AI pipelines to NIST FIPS 203 ML-KEM-768 in days with @withnen/gateway and zero backend rewrite.",
  alternates: {
    canonical: "https://withnen.com/pqc-migration",
  },
};

function resolveCalEmbedUrl(): string | null {
  const raw =
    process.env.CALCOM_EMBED_URL?.trim() ||
    process.env.NEXT_PUBLIC_CAL_LINK?.trim();
  if (!raw) return null;

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    if (parsed.hostname !== "cal.com" && parsed.hostname !== "app.cal.com") {
      return null;
    }
    parsed.searchParams.set("embed", "true");
    return parsed.toString();
  } catch {
    return null;
  }
}

export default function PqcMigrationPage() {
  const calEmbedUrl = resolveCalEmbedUrl();

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <SiteHeader />

      <main className="flex-1 w-full">
        <section className="w-full py-20 md:py-24 px-4 relative overflow-hidden">
          <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[540px] h-[300px] bg-primary/5 rounded-full blur-[100px] pointer-events-none" />

          <div className="max-w-5xl mx-auto text-center relative z-10">
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-5 leading-tight">
              Move APIs and AI pipelines to{" "}
              <span className="gradient-text">NIST FIPS 203</span> in days
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed mb-8">
              Deploy @withnen/gateway in front of your existing services. Keep
              your backend code untouched while payloads stay ciphertext across
              every hop.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/scan"
                className={buttonVariants({ variant: "default" })}
              >
                Run Free Exposure Scan <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
              <Link
                href="/docs/gateway"
                className={buttonVariants({ variant: "outline" })}
              >
                Read Gateway Docs
              </Link>
            </div>
          </div>
        </section>

        <section className="w-full pb-16 px-4">
          <div className="max-w-5xl mx-auto grid md:grid-cols-3 gap-6">
            <div className="rounded-2xl border border-border bg-muted/20 p-6">
              <Shield className="h-5 w-5 text-primary mb-3" />
              <h2 className="font-semibold text-foreground mb-2">
                TLS + Nen layering
              </h2>
              <p className="text-sm text-muted-foreground">
                TLS secures the network channel. Nen adds ML-KEM-768 payload
                encryption so CDNs, logs, and proxies see only ciphertext.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-muted/20 p-6">
              <Terminal className="h-5 w-5 text-primary mb-3" />
              <h2 className="font-semibold text-foreground mb-2">
                Zero backend rewrite
              </h2>
              <p className="text-sm text-muted-foreground">
                @withnen/gateway terminates NEN-PROTOCOL-V3 at your perimeter.
                Your upstream services receive standard HTTP requests over your
                private network.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-muted/20 p-6">
              <Check className="h-5 w-5 text-primary mb-3" />
              <h2 className="font-semibold text-foreground mb-2">
                Clear trust boundary
              </h2>
              <p className="text-sm text-muted-foreground">
                Both Nen endpoints hold plaintext by design. @withnen/ai hides
                prompts from your own stack, not from the model provider.
              </p>
            </div>
          </div>
        </section>

        <section className="w-full pb-16 px-4">
          <div className="max-w-5xl mx-auto rounded-2xl border border-border bg-muted/15 p-6 md:p-8 space-y-6">
            <div>
              <p className="text-xs font-mono uppercase tracking-[0.16em] text-primary mb-2">
                SBOM · CBOM · QBOM · HSM Works &amp; Reports
              </p>
              <h2 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
                End-to-end cryptographic discovery &amp; pilot support
              </h2>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              {[
                "Conduct cryptographic discovery and security assessments across IT infrastructure.",
                "Identify existing encryption algorithms such as RSA, ECC and Diffie-Hellman.",
                "Develop and maintain cryptographic inventories (CBOM) alongside SBOM and QBOM work.",
                "Assess security configurations, digital certificates, TLS, SSH, VPN and PKI.",
                "Evaluate HSM and KMS key-custody architectures for post-quantum readiness.",
                "Support Post-Quantum Cryptography migration planning and pilot testing.",
              ].map((item) => (
                <div
                  key={item}
                  className="rounded-xl border border-border/70 bg-background/70 p-4 flex items-start gap-2.5"
                >
                  <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {item}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="w-full pb-24 px-4">
          <div className="max-w-3xl mx-auto">
            <div className="mb-6">
              <h2 className="text-2xl font-bold tracking-tight text-foreground mb-2">
                Book a PQC Migration Assessment
              </h2>
              <p className="text-sm text-muted-foreground">
                Share your API stack, compliance goals, and timeline to receive
                an engineering rollout plan.
              </p>
            </div>

            <AssessmentForm calEmbedUrl={calEmbedUrl} />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

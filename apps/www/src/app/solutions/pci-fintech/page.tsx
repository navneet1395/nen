import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { CodeBlock } from "@/components/code-block";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ArrowRight, Check, Landmark, Lock, ShieldCheck } from "lucide-react";

const PAGE_URL = "https://withnen.com/solutions/pci-fintech";

export const metadata: Metadata = {
  title: "PCI FinTech Payload Encryption | Nen",
  description:
    "Keep cardholder data, payment webhooks, and ledger payloads as ciphertext past TLS termination using NEN-PROTOCOL-V3, @withnen/gateway, and @withnen/seal. Endpoints hold plaintext by design.",
  keywords: [
    "PCI-DSS payload encryption",
    "PCI Req 3.6 key rotation",
    "PCI Req 10 audit log",
    "fintech post-quantum API",
    "ML-KEM-768 fintech",
    "TLS + Nen",
  ],
  alternates: {
    canonical: PAGE_URL,
  },
  openGraph: {
    title: "PCI FinTech Payload Encryption | Nen",
    description:
      "TLS protects the channel. Nen keeps financial payloads as ciphertext past TLS termination with NEN-PROTOCOL-V3 and hash-chained audit evidence.",
    url: PAGE_URL,
    siteName: "Nen",
    type: "website",
  },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  url: PAGE_URL,
  name: "PCI FinTech Payload Encryption",
  description:
    "Keep financial payloads as ciphertext past TLS termination across CDN nodes, proxies, and logs using NEN-PROTOCOL-V3. Endpoints hold plaintext by design.",
  isPartOf: { "@id": "https://withnen.com/#website" },
  about: { "@id": "https://withnen.com/#software" },
};

export default function PciFintechPage() {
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
              <Landmark className="w-3.5 h-3.5 mr-1.5" /> TLS + Nen for PCI FinTech
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-6 leading-tight">
              Protect financial payloads <span className="gradient-text">after TLS termination</span>
            </h1>
            <p className="text-lg md:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed mb-8">
              TLS secures the wire hop. Nen keeps transaction bodies, account identifiers, and webhooks as ciphertext across proxies, queues, and logs using NEN-PROTOCOL-V3.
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
              Everything between the client and the Nen server or Gateway stays ChaCha20-Poly1305 ciphertext.
            </p>
            <p className="text-muted-foreground leading-relaxed">
              Both Nen endpoints hold plaintext by design because your payment processor must read transaction fields.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 mb-14">
            <Card className="glass shadow-none">
              <CardHeader>
                <CardTitle className="text-lg">PCI-DSS Req 3.6 key ratchet</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground leading-relaxed">
                Run client.rekey() to ratchet HKDF-SHA256 session keys forward with zero key material on the wire.
              </CardContent>
            </Card>

            <Card className="glass shadow-none">
              <CardHeader>
                <CardTitle className="text-lg">PCI-DSS Req 10 audit chain</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground leading-relaxed">
                @withnen/gateway writes SHA-256 hash-chained records for handshakes, rekeys, and rejected requests with ISO-xxxx error codes.
              </CardContent>
            </Card>

            <Card className="glass shadow-none">
              <CardHeader>
                <CardTitle className="text-lg">Signed encrypted webhooks</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground leading-relaxed">
                Use sealWebhook and openWebhook to bind payment event payloads to ML-KEM-768 and ML-DSA-65 signatures.
              </CardContent>
            </Card>
          </div>

          <h2 className="text-2xl font-bold tracking-tight mb-4">
            Deploy @withnen/gateway in front of ledger APIs
          </h2>
          <p className="text-muted-foreground leading-relaxed mb-4">
            Terminate NEN-PROTOCOL-V3 at the Gateway and forward clean requests to existing payment services without backend rewrites.
          </p>

          <CodeBlock>{`import { createServer } from "node:http";
import { createNenGateway } from "@withnen/gateway";

const gateway = createNenGateway({
  upstream: "http://127.0.0.1:8080",
  license: process.env.NEN_LICENSE,
  enforcement: "fail-closed",
  strict: true,
});

createServer(gateway.nodeHandler).listen(3000);
// gateway.audit.export() maps PCI-DSS Req 3.6 and Req 10 evidence`}</CodeBlock>

          <h2 className="text-2xl font-bold tracking-tight mt-12 mb-4">
            Security guarantees for financial teams
          </h2>
          <ul className="space-y-3 mb-12">
            {[
              "Hybrid X25519 + ML-KEM-768 handshake resists harvest-now-decrypt-later collection on stored ciphertext.",
              "Mandatory HMAC-SHA256 covers METHOD, PATH, TIMESTAMP, and X-Nen-Nonce on every request.",
              "Server session stores hold only derived { encKey, macKey } pairs under Redis or Upstash TTLs.",
              "gateway.audit.export() outputs integrity verification and PCI-DSS Req 3.6 and Req 10 mappings.",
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
              Measure your payment API exposure
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto mb-6">
              Run a real X25519MLKEM768 probe and OpenAPI plaintext scan, or book a guided Gateway rollout.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link href="/scan" className={buttonVariants({ variant: "default" })}>
                Open PQC Scanner <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
              <Link href="/pqc-migration" className={buttonVariants({ variant: "outline" })}>
                Schedule Migration Assessment
              </Link>
              <Link href="/docs/seal" className={buttonVariants({ variant: "outline" })}>
                Read Seal Docs
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

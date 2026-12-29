import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { CodeBlock } from "@/components/code-block";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ArrowRight, Check, Lock, ShieldCheck, Sparkles, X } from "lucide-react";

const PAGE_URL = "https://withnen.com/solutions/private-ai";

export const metadata: Metadata = {
  title: "Private AI and LLM Prompt Encryption | Nen",
  description:
    "Hide LLM prompts and streamed tokens from your own stack and intermediaries with @withnen/ai and NEN-PROTOCOL-V3. Does not hide prompts from the model provider.",
  keywords: [
    "encrypt LLM prompts compliance",
    "private AI payload encryption",
    "@withnen/ai",
    "encrypted SSE streaming",
    "withnen-seal Python AI",
    "TLS + Nen",
  ],
  alternates: {
    canonical: PAGE_URL,
  },
  openGraph: {
    title: "Private AI and LLM Prompt Encryption | Nen",
    description:
      "TLS protects the channel. @withnen/ai hides prompts and streamed tokens from your own CDN, edge, logs, and proxies, not from the model provider.",
    url: PAGE_URL,
    siteName: "Nen",
    type: "website",
  },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  url: PAGE_URL,
  name: "Private AI and LLM Prompt Encryption",
  description:
    "@withnen/ai hides prompts and streamed tokens from your own infrastructure and intermediaries, not from the model provider. Endpoints hold plaintext by design.",
  isPartOf: { "@id": "https://withnen.com/#website" },
  about: { "@id": "https://withnen.com/#software" },
};

export default function PrivateAiPage() {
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
              <Sparkles className="w-3.5 h-3.5 mr-1.5" /> TLS + Nen for Private AI and LLM Apps
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-6 leading-tight">
              Hide LLM prompts across <span className="gradient-text">your own infrastructure</span>
            </h1>
            <p className="text-lg md:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed mb-8">
              TLS protects each network hop.{" "}
              <code className="text-primary/80 bg-muted/50 px-1.5 py-0.5 rounded text-base">@withnen/ai</code>{" "}
              keeps prompts and streamed tokens as ciphertext from the browser to your backend, hiding them from your own edge, CDN, proxies, and logs.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/scan"
                className={buttonVariants({ variant: "default", size: "lg" })}
              >
                Scan Your AI API <ArrowRight className="ml-2 h-4 w-4" />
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
          <div className="grid md:grid-cols-2 gap-6 mb-12">
            <Card className="border-primary/20 bg-primary/5 shadow-none">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-primary text-lg">
                  <Check className="w-5 h-5" /> What Nen protects
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground leading-relaxed space-y-2">
                <p>
                  Prompts and streamed SSE chunks stay ciphertext across your CDN, API gateway, load balancers, and log pipelines.
                </p>
                <p>
                  Only the browser client and your terminating backend endpoint hold plaintext.
                </p>
              </CardContent>
            </Card>

            <Card className="border-red-400/20 bg-red-400/5 shadow-none">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-red-400 text-lg">
                  <X className="w-5 h-5" /> What Nen does not hide
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground leading-relaxed space-y-2">
                <p>
                  <code className="text-primary/80 bg-muted/50 px-1.5 py-0.5 rounded text-xs">@withnen/ai</code>{" "}
                  hides prompts from your own stack and intermediaries, not from the model provider.
                </p>
                <p>
                  OpenAI, Anthropic, or your hosted LLM must read plaintext to run inference.
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-6 md:p-8 mb-12">
            <h2 className="text-xl font-bold mb-3 flex items-center gap-2">
              <Lock className="w-5 h-5 text-primary" /> Python AI workers and RAG pipelines
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Pair{" "}
              <code className="text-primary/80 bg-muted/50 px-1.5 py-0.5 rounded text-sm">@withnen/ai</code>{" "}
              in TypeScript with{" "}
              <code className="text-primary/80 bg-muted/50 px-1.5 py-0.5 rounded text-sm">withnen-seal</code>{" "}
              in Python to seal RAG documents, embeddings metadata, and async inference queues under ML-KEM-768.
            </p>
          </div>

          <h2 className="text-2xl font-bold tracking-tight mb-4">
            Encrypted streaming with @withnen/ai
          </h2>
          <p className="text-muted-foreground leading-relaxed mb-4">
            <code className="text-primary/80 bg-muted/50 px-1.5 py-0.5 rounded text-sm">createSecureOpenAI</code>{" "}
            and{" "}
            <code className="text-primary/80 bg-muted/50 px-1.5 py-0.5 rounded text-sm">createSecureAnthropic</code>{" "}
            encrypt requests and decrypt each{" "}
            <code className="text-primary/80 bg-muted/50 px-1.5 py-0.5 rounded text-sm">withNenStream</code>{" "}
            SSE token with per-chunk XOR nonces.
          </p>

          <CodeBlock>{`import { createSecureOpenAI } from "@withnen/ai/client";

const ai = createSecureOpenAI({ baseUrl: "https://api.example.com" });

for await (const delta of ai.chat.completions.stream({ messages })) {
  process.stdout.write(delta);
}
// Browser-to-backend prompts and SSE chunks stay ChaCha20-Poly1305 ciphertext`}</CodeBlock>

          <h2 className="text-2xl font-bold tracking-tight mt-12 mb-4">
            Architecture checklist
          </h2>
          <ul className="space-y-3 mb-12">
            {[
              "Per-chunk ChaCha20-Poly1305 tags and XOR-counter nonces protect streamed LLM tokens.",
              "Hybrid X25519 + ML-KEM-768 handshakes defend stored logs against future quantum decryption.",
              "Python services seal queue payloads with withnen-seal and interoperate with @withnen/seal.",
              "Your terminating backend decrypts once and calls the upstream model over TLS.",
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
              Audit your AI pipeline exposure
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto mb-6">
              Detect plaintext prompt fields in OpenAPI specs or logs with our PQC Scanner, or review the Python SDK docs.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link href="/scan" className={buttonVariants({ variant: "default" })}>
                Open PQC Scanner <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
              <Link href="/pqc-migration" className={buttonVariants({ variant: "outline" })}>
                Schedule Migration Assessment
              </Link>
              <Link href="/docs/python" className={buttonVariants({ variant: "outline" })}>
                Read Python SDK Docs
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

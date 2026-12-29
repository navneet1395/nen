import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { PricingCheckout } from "@/components/pricing-checkout";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Run Open Source Nen free. Upgrade to Cloud, Team, or Enterprise Custom for @withnen/gateway licenses, audit logs, and compliance evidence.",
  alternates: {
    canonical: "https://withnen.com/pricing",
  },
};

export default function PricingPage() {
  const teamPriceLabel =
    process.env.NEXT_PUBLIC_TEAM_PRICE_LABEL?.trim() || "Team Plan";

  const pricingJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: "Nen Platform and @withnen/gateway",
    description:
      "TLS protects the channel; Nen encrypts API payloads between endpoints with FIPS 203 ML-KEM-768.",
    brand: {
      "@type": "Brand",
      name: "Nen",
    },
    offers: [
      {
        "@type": "Offer",
        name: "Open Source",
        price: "0",
        priceCurrency: "USD",
        url: "https://withnen.com/docs/quickstart",
      },
      {
        "@type": "Offer",
        name: "Cloud",
        price: "79",
        priceCurrency: "USD",
        url: "https://withnen.com/pricing",
      },
      {
        "@type": "Offer",
        name: "Team",
        description: teamPriceLabel,
        url: "https://withnen.com/pricing",
      },
      {
        "@type": "Offer",
        name: "Enterprise Custom",
        url: "https://withnen.com/pqc-migration",
      },
    ],
  };

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(pricingJsonLd) }}
      />
      <SiteHeader />

      <main className="flex-1 w-full">
        <section className="w-full py-20 md:py-24 px-4 text-center relative overflow-hidden">
          <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[500px] h-[300px] bg-primary/5 rounded-full blur-[100px] pointer-events-none" />

          <div className="relative z-10 max-w-3xl mx-auto">
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-5 leading-tight">
              Free to protect.{" "}
              <span className="gradient-text">Pay for the proof.</span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              The open-source SDK encrypts payloads with no limits. Paid tiers
              unlock @withnen/gateway licenses, metrics, and audit logs.
            </p>
          </div>
        </section>

        <section className="w-full pb-24 px-4">
          <Suspense fallback={null}>
            <PricingCheckout teamPriceLabel={teamPriceLabel} />
          </Suspense>

          <p className="text-center text-sm text-muted-foreground/70 mt-12 max-w-xl mx-auto">
            TLS protects the network channel; Nen keeps payloads ciphertext
            between your two endpoints. Read{" "}
            <Link
              href="/why-not-cloudflare"
              className="text-primary hover:underline"
            >
              Why not Cloudflare?
            </Link>{" "}
            to check if PQ-TLS meets your needs.
          </p>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

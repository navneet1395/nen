"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, AlertCircle, Check, Loader2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { trackMetaEvent } from "@/lib/meta-events";

interface PricingCheckoutProps {
  teamPriceLabel: string;
}

interface CheckoutApiResponse {
  ok?: boolean;
  configured?: boolean;
  url?: string;
  error?: string;
}

const OSS_FEATURES = [
  "@withnen/client and @withnen/server",
  "NEN-PROTOCOL-V3 with ML-KEM-768",
  "ChaCha20-Poly1305 and per-request HMAC",
  "Encrypted SSE streams via @withnen/ai",
  "In-memory, Redis, and Upstash stores",
  "Public protocol spec and threat model",
];

const CLOUD_FEATURES = [
  "Everything in Open Source",
  "Self-serve @withnen/gateway license",
  "Proxy, Prometheus metrics, and audit log",
  "Session and key-rotation visibility",
  "Signed ML-DSA-65 license token",
  "Email support",
];

const TEAM_FEATURES = [
  "Everything in Cloud",
  "Full @withnen/gateway feature flags",
  "OpenTelemetry tracing and TLS termination",
  "SAML and SSO access controls",
  "Tamper-evident compliance audit export",
  "Priority engineering support",
];

const ENTERPRISE_FEATURES = [
  "Everything in Team",
  "Dedicated FIPS 203 migration plan",
  "Custom KMS and HSM key integration",
  "SOC 2, HIPAA, and PCI-DSS evidence export",
  "Custom SLA and architecture review",
  "Dedicated solutions engineer",
];

export function PricingCheckout({ teamPriceLabel }: PricingCheckoutProps) {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [loadingTier, setLoadingTier] = useState<"cloud" | "team" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dismissedCanceled, setDismissedCanceled] = useState(false);

  const canceled = !dismissedCanceled && searchParams.get("canceled") === "1";

  async function startCheckout(tier: "cloud" | "team") {
    setErrorMsg(null);
    setDismissedCanceled(true);
    setLoadingTier(tier);

    void trackMetaEvent("CheckoutStarted", { customData: { tier } });

    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tier,
          ...(email.trim() ? { email: email.trim() } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as CheckoutApiResponse;

      if (!res.ok || !data.ok || !data.url) {
        setErrorMsg(
          data.error ||
            "Checkout could not start. Check Stripe server configuration.",
        );
        return;
      }

      window.location.assign(data.url);
    } catch {
      setErrorMsg("Network error. Try again.");
    } finally {
      setLoadingTier(null);
    }
  }

  return (
    <div className="max-w-7xl mx-auto">
      <div className="max-w-md mx-auto mb-8">
        <label
          htmlFor="checkout-email"
          className="block text-xs font-medium text-muted-foreground mb-1.5 text-left"
        >
          Billing email (optional)
        </label>
        <input
          id="checkout-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="security@company.com"
          className="w-full rounded-lg border border-border bg-background/80 px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      {canceled && (
        <div
          role="status"
          className="max-w-2xl mx-auto mb-8 flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-4 text-sm text-foreground"
        >
          <AlertCircle className="h-4 w-4 text-primary mt-0.5 shrink-0" />
          <p>You canceled Stripe Checkout. Pick a tier when you want to continue.</p>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="max-w-2xl mx-auto mb-8 flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-foreground"
        >
          <AlertCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
          <p>{errorMsg}</p>
        </div>
      )}

      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
        {/* Open Source */}
        <div className="relative flex flex-col rounded-2xl border border-border bg-muted/20 p-7">
          <h2 className="text-lg font-bold mb-1 text-foreground">Open Source</h2>
          <div className="flex items-baseline gap-1 mb-2">
            <span className="text-4xl font-extrabold tracking-tight text-foreground">
              $0
            </span>
          </div>
          <p className="text-sm text-muted-foreground/80 mb-6 min-h-[40px]">
            Run the MIT client and server SDKs with no limits.
          </p>

          <Link
            href="/docs/quickstart"
            className={buttonVariants({
              variant: "outline",
              className: "w-full font-semibold mb-7",
            })}
          >
            Start Building <ArrowRight className="ml-1.5 h-4 w-4" />
          </Link>

          <ul className="space-y-3">
            {OSS_FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-sm">
                <Check className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <span className="text-muted-foreground/80">{f}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Cloud */}
        <div className="relative flex flex-col rounded-2xl border border-primary/40 glow-blue bg-muted/30 p-7">
          <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground shadow">
            Most popular
          </span>
          <h2 className="text-lg font-bold mb-1 text-foreground">Cloud</h2>
          <div className="flex items-baseline gap-1 mb-2">
            <span className="text-4xl font-extrabold tracking-tight text-foreground">
              $79
            </span>
            <span className="text-muted-foreground/80 text-sm">/mo</span>
          </div>
          <p className="text-sm text-muted-foreground/80 mb-6 min-h-[40px]">
            Run @withnen/gateway with proxy metrics and audit logs.
          </p>

          <Button
            type="button"
            disabled={loadingTier !== null}
            onClick={() => void startCheckout("cloud")}
            className="w-full font-semibold mb-7 cursor-pointer"
          >
            {loadingTier === "cloud" ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                Starting checkout...
              </>
            ) : (
              <>
                Subscribe to Cloud <ArrowRight className="ml-1.5 h-4 w-4" />
              </>
            )}
          </Button>

          <ul className="space-y-3">
            {CLOUD_FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-sm">
                <Check className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <span className="text-muted-foreground/80">{f}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Team */}
        <div className="relative flex flex-col rounded-2xl border border-border bg-muted/20 p-7">
          <h2 className="text-lg font-bold mb-1 text-foreground">Team</h2>
          <div className="flex items-baseline gap-1 mb-2">
            <span className="text-3xl font-extrabold tracking-tight text-foreground">
              {teamPriceLabel}
            </span>
          </div>
          <p className="text-sm text-muted-foreground/80 mb-6 min-h-[40px]">
            Unlock tracing, SSO, and TLS options in @withnen/gateway.
          </p>

          <Button
            type="button"
            variant="outline"
            disabled={loadingTier !== null}
            onClick={() => void startCheckout("team")}
            className="w-full font-semibold mb-7 cursor-pointer"
          >
            {loadingTier === "team" ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                Starting checkout...
              </>
            ) : (
              <>
                Subscribe to Team <ArrowRight className="ml-1.5 h-4 w-4" />
              </>
            )}
          </Button>

          <ul className="space-y-3">
            {TEAM_FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-sm">
                <Check className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <span className="text-muted-foreground/80">{f}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Enterprise Custom */}
        <div className="relative flex flex-col rounded-2xl border border-border bg-muted/20 p-7">
          <h2 className="text-lg font-bold mb-1 text-foreground">
            Enterprise Custom
          </h2>
          <div className="flex items-baseline gap-1 mb-2">
            <span className="text-4xl font-extrabold tracking-tight text-foreground">
              Custom
            </span>
          </div>
          <p className="text-sm text-muted-foreground/80 mb-6 min-h-[40px]">
            Plan a FIPS 203 migration with compliance evidence export.
          </p>

          <Link
            href="/pqc-migration"
            className={buttonVariants({
              variant: "outline",
              className: "w-full font-semibold mb-7",
            })}
          >
            Book PQC Assessment <ArrowRight className="ml-1.5 h-4 w-4" />
          </Link>

          <ul className="space-y-3">
            {ENTERPRISE_FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-sm">
                <Check className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <span className="text-muted-foreground/80">{f}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

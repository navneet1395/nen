"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Check, Copy, KeyRound, Loader2 } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { Button, buttonVariants } from "@/components/ui/button";

interface SessionLicenseResponse {
  ok?: boolean;
  configured?: boolean;
  tier?: string;
  customerEmail?: string;
  license?: string;
  authorityPublicKeyB64?: string;
  error?: string;
}

function PricingSuccessContent() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session_id")?.trim() ?? "";

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<SessionLicenseResponse | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadSessionLicense() {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/checkout/session?session_id=${encodeURIComponent(sessionId)}`,
        );
        const json = (await res
          .json()
          .catch(() => ({}))) as SessionLicenseResponse;
        if (active) {
          setData(json);
        }
      } catch {
        if (active) {
          setData({
            ok: false,
            error: "Could not reach /api/checkout/session.",
          });
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadSessionLicense();
    return () => {
      active = false;
    };
  }, [sessionId]);

  async function copyLicense() {
    if (!data?.license) return;
    try {
      await navigator.clipboard.writeText(data.license);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto rounded-2xl border border-border bg-muted/20 p-8">
      {loading ? (
        <div className="flex items-center gap-3 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <p>Checking your Stripe session and minting your license token...</p>
        </div>
      ) : data?.ok && data.license ? (
        <div className="space-y-6">
          <div className="flex items-start gap-3">
            <KeyRound className="h-6 w-6 text-primary mt-0.5 shrink-0" />
            <div>
              <h2 className="text-xl font-bold text-foreground">
                Your @withnen/gateway license is ready
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Tier: <span className="font-semibold text-foreground">{data.tier}</span>
                {data.customerEmail ? ` (${data.customerEmail})` : ""}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-background/80 p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                License Token
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void copyLicense()}
                className="cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="mr-1.5 h-3.5 w-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                    Copy token
                  </>
                )}
              </Button>
            </div>
            <pre className="text-xs font-mono break-all whitespace-pre-wrap text-foreground">
              {data.license}
            </pre>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-foreground">
              Set your environment variables
            </h3>
            <p className="text-sm text-muted-foreground">
              Pass this token to NEN_LICENSE before you start @withnen/gateway.
            </p>
            <pre className="rounded-xl border border-border bg-background/80 p-4 text-xs font-mono overflow-x-auto text-foreground">
{`export NEN_LICENSE="${data.license}"${
  data.authorityPublicKeyB64
    ? `\nexport NEN_LICENSE_AUTHORITY_PUBLIC_KEY="${data.authorityPublicKeyB64}"`
    : ""
}`}
            </pre>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/docs/gateway"
              className={buttonVariants({ variant: "default" })}
            >
              Read Gateway Docs
            </Link>
            <Link
              href="/pricing"
              className={buttonVariants({ variant: "outline" })}
            >
              Back to Pricing
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-foreground"
          >
            <AlertCircle className="h-5 w-5 text-destructive mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">License minting did not complete</p>
              <p className="text-muted-foreground mt-1">
                {data?.error || "Verify Stripe and signing environment variables."}
              </p>
            </div>
          </div>
          <Link
            href="/pricing"
            className={buttonVariants({ variant: "outline" })}
          >
            Return to Pricing
          </Link>
        </div>
      )}
    </div>
  );
}

export default function PricingSuccessPage() {
  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="flex-1 w-full py-20 px-4">
        <div className="max-w-3xl mx-auto text-center mb-10">
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-3">
            Gateway License Provisioning
          </h1>
          <p className="text-muted-foreground">
            Mint an ML-DSA-65 signed token for your Stripe Checkout session.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="max-w-3xl mx-auto rounded-2xl border border-border bg-muted/20 p-8 text-sm text-muted-foreground">
              Loading checkout session...
            </div>
          }
        >
          <PricingSuccessContent />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

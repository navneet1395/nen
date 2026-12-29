import crypto from "node:crypto";
import { issueLicense, type LicenseFeature } from "@withnen/gateway";

export type CheckoutTier = "cloud" | "team";

export type CreateCheckoutSessionResult =
  | {
      ok: true;
      configured: true;
      sessionId: string;
      url: string;
    }
  | {
      ok: false;
      configured: boolean;
      status: number;
      error: string;
    };

export type MintLicenseResult =
  | {
      ok: true;
      configured: true;
      tier: CheckoutTier;
      customerEmail?: string;
      license: string;
      authorityPublicKeyB64?: string;
    }
  | {
      ok: false;
      configured: boolean;
      status: number;
      error: string;
    };

interface StripeSubscriptionResponse {
  current_period_end?: number;
  items?: {
    data?: Array<{
      current_period_end?: number;
    }>;
  };
}

interface StripeSessionResponse {
  id?: string;
  url?: string;
  payment_status?: string;
  status?: string;
  customer_email?: string | null;
  customer_details?: {
    email?: string | null;
  } | null;
  metadata?: Record<string, string> | null;
  subscription?: string | StripeSubscriptionResponse | null;
}

const CLOUD_FEATURES: LicenseFeature[] = ["proxy", "metrics", "audit"];
const TEAM_FEATURES: LicenseFeature[] = [
  "proxy",
  "metrics",
  "tracing",
  "audit",
  "tls",
  "sso",
];

function resolveBaseOrigin(origin?: string): string {
  const candidate =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    origin?.trim() ||
    "https://withnen.com";
  try {
    const parsed = new URL(candidate);
    return parsed.origin;
  } catch {
    return "https://withnen.com";
  }
}

export async function createCheckoutSession(params: {
  tier: string;
  customerEmail?: string;
  origin?: string;
}): Promise<CreateCheckoutSessionResult> {
  if (params.tier !== "cloud" && params.tier !== "team") {
    return {
      ok: false,
      configured: true,
      status: 400,
      error: "Select the cloud or team tier.",
    };
  }

  const tier: CheckoutTier = params.tier;
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim();
  const priceId =
    tier === "team"
      ? process.env.STRIPE_PRICE_TEAM_MONTHLY?.trim()
      : process.env.STRIPE_PRICE_CLOUD_MONTHLY?.trim();

  if (!stripeSecretKey || !priceId) {
    return {
      ok: false,
      configured: false,
      status: 503,
      error:
        "Stripe checkout requires STRIPE_SECRET_KEY and the tier price ID.",
    };
  }

  const baseOrigin = resolveBaseOrigin(params.origin);
  const body = new URLSearchParams();
  body.set("mode", "subscription");
  body.set("line_items[0][price]", priceId);
  body.set("line_items[0][quantity]", "1");
  body.set("metadata[nen_tier]", tier);
  body.set(
    "success_url",
    `${baseOrigin}/pricing/success?session_id={CHECKOUT_SESSION_ID}`,
  );
  body.set("cancel_url", `${baseOrigin}/pricing?canceled=1`);

  if (params.customerEmail?.trim()) {
    body.set("customer_email", params.customerEmail.trim());
  }

  try {
    const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
      signal: AbortSignal.timeout(10000),
    });

    const data = (await res.json().catch(() => null)) as StripeSessionResponse | null;
    if (!res.ok || !data?.id || !data?.url) {
      return {
        ok: false,
        configured: true,
        status: 502,
        error: "Stripe rejected the checkout session request.",
      };
    }

    return {
      ok: true,
      configured: true,
      sessionId: data.id,
      url: data.url,
    };
  } catch {
    return {
      ok: false,
      configured: true,
      status: 502,
      error: "Stripe checkout request failed.",
    };
  }
}

function decodeBase64Key(b64: string): Uint8Array {
  const cleaned = b64.trim();
  if (!cleaned || !/^[A-Za-z0-9+/=]+$/.test(cleaned)) {
    throw new Error("invalid base64");
  }
  const buf = Buffer.from(cleaned, "base64");
  if (buf.length === 0) {
    throw new Error("empty key");
  }
  return new Uint8Array(buf);
}

export async function mintLicenseForPaidSession(
  sessionId: string,
): Promise<MintLicenseResult> {
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim();
  const signingKeyB64 = process.env.NEN_LICENSE_SIGNING_KEY?.trim();

  if (!stripeSecretKey || !signingKeyB64) {
    return {
      ok: false,
      configured: false,
      status: 503,
      error:
        "License minting requires STRIPE_SECRET_KEY and NEN_LICENSE_SIGNING_KEY.",
    };
  }

  const trimmedId = sessionId.trim();
  if (!trimmedId) {
    return {
      ok: false,
      configured: true,
      status: 400,
      error: "Provide a valid session_id.",
    };
  }

  let session: StripeSessionResponse | null = null;
  try {
    const res = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(trimmedId)}?expand[]=subscription`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
        },
        signal: AbortSignal.timeout(10000),
      },
    );

    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        status: res.status === 404 ? 404 : 502,
        error: "Stripe did not return the checkout session.",
      };
    }

    session = (await res.json().catch(() => null)) as StripeSessionResponse | null;
  } catch {
    return {
      ok: false,
      configured: true,
      status: 502,
      error: "Stripe session lookup failed.",
    };
  }

  if (!session?.id) {
    return {
      ok: false,
      configured: true,
      status: 502,
      error: "Stripe returned an invalid session payload.",
    };
  }

  if (session.payment_status !== "paid" || session.status !== "complete") {
    return {
      ok: false,
      configured: true,
      status: 402,
      error: "Payment is not complete for this checkout session.",
    };
  }

  const tier: CheckoutTier =
    session.metadata?.nen_tier === "team" ? "team" : "cloud";
  const features = tier === "team" ? TEAM_FEATURES : CLOUD_FEATURES;
  const fallbackExp = Math.floor(Date.now() / 1000) + 31 * 86400;
  const sub =
    typeof session.subscription === "object" && session.subscription !== null
      ? session.subscription
      : undefined;
  const exp =
    sub?.items?.data?.[0]?.current_period_end ??
    sub?.current_period_end ??
    fallbackExp;

  const customerEmail =
    session.customer_details?.email || session.customer_email || undefined;

  let license: string;
  try {
    const secretKey = decodeBase64Key(signingKeyB64);
    license = issueLicense(
      {
        id: `lic_${session.id}`,
        sub: customerEmail || session.id,
        plan: tier,
        features,
        exp,
      },
      secretKey,
    );
  } catch {
    return {
      ok: false,
      configured: true,
      status: 500,
      error: "Invalid NEN_LICENSE_SIGNING_KEY format.",
    };
  }

  const authorityPublicKeyB64 =
    process.env.NEN_LICENSE_AUTHORITY_PUBLIC_KEY?.trim() || undefined;

  return {
    ok: true,
    configured: true,
    tier,
    ...(customerEmail ? { customerEmail } : {}),
    license,
    ...(authorityPublicKeyB64 ? { authorityPublicKeyB64 } : {}),
  };
}

export function verifyStripeWebhookSignature(
  rawBody: string,
  sigHeader: string | null | undefined,
  secret: string,
): boolean {
  if (!sigHeader || !secret) {
    return false;
  }

  let timestampStr: string | undefined;
  const v1Signatures: string[] = [];

  for (const part of sigHeader.split(",")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const value = part.slice(eqIdx + 1).trim();
    if (key === "t" && !timestampStr) {
      timestampStr = value;
    } else if (key === "v1" && value) {
      v1Signatures.push(value);
    }
  }

  if (!timestampStr || !/^\d+$/.test(timestampStr) || v1Signatures.length === 0) {
    return false;
  }

  const timestamp = Number.parseInt(timestampStr, 10);
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > 300) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestampStr}.${rawBody}`, "utf8")
    .digest();

  for (const candidateHex of v1Signatures) {
    if (!/^[0-9a-fA-F]{64}$/.test(candidateHex)) {
      continue;
    }
    const candidateBuf = Buffer.from(candidateHex, "hex");
    if (
      candidateBuf.length === expected.length &&
      crypto.timingSafeEqual(candidateBuf, expected)
    ) {
      return true;
    }
  }

  return false;
}

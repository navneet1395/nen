import { recordLead } from "@/lib/leads";
import {
  mintLicenseForPaidSession,
  verifyStripeWebhookSignature,
} from "@/lib/stripe";

interface StripeWebhookEvent {
  id?: string;
  type?: string;
  data?: {
    object?: {
      id?: string;
      customer_email?: string | null;
      customer_details?: {
        email?: string | null;
      } | null;
      metadata?: Record<string, string> | null;
    };
  };
}

export async function GET(req: Request) {
  let sessionId = "";
  try {
    sessionId = new URL(req.url).searchParams.get("session_id")?.trim() ?? "";
  } catch {
    sessionId = "";
  }

  const result = await mintLicenseForPaidSession(sessionId);
  if (!result.ok) {
    return Response.json(
      {
        ok: false,
        configured: result.configured,
        error: result.error,
      },
      { status: result.status },
    );
  }

  return Response.json(
    {
      ok: true,
      configured: true,
      tier: result.tier,
      ...(result.customerEmail ? { customerEmail: result.customerEmail } : {}),
      license: result.license,
      ...(result.authorityPublicKeyB64
        ? { authorityPublicKeyB64: result.authorityPublicKeyB64 }
        : {}),
    },
    { status: 200 },
  );
}

export async function POST(req: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return Response.json(
      {
        ok: false,
        configured: false,
        error:
          "Stripe webhook verification requires STRIPE_WEBHOOK_SECRET.",
      },
      { status: 503 },
    );
  }

  const rawBody = await req.text();
  const sigHeader = req.headers.get("stripe-signature");

  if (!verifyStripeWebhookSignature(rawBody, sigHeader, webhookSecret)) {
    return Response.json(
      {
        ok: false,
        configured: true,
        error: "Invalid Stripe-Signature header.",
      },
      { status: 400 },
    );
  }

  let event: StripeWebhookEvent;
  try {
    event = JSON.parse(rawBody) as StripeWebhookEvent;
  } catch {
    return Response.json(
      {
        ok: false,
        configured: true,
        error: "Invalid webhook JSON payload.",
      },
      { status: 400 },
    );
  }

  if (!event || typeof event !== "object" || typeof event.type !== "string") {
    return Response.json(
      {
        ok: false,
        configured: true,
        error: "Missing Stripe event type.",
      },
      { status: 400 },
    );
  }

  if (event.type === "checkout.session.completed") {
    const sessionId =
      typeof event.data?.object?.id === "string"
        ? event.data.object.id.trim()
        : "";
    if (!sessionId) {
      return Response.json(
        {
          ok: false,
          configured: true,
          error: "Missing checkout session ID in webhook event.",
        },
        { status: 400 },
      );
    }

    const minted = await mintLicenseForPaidSession(sessionId);
    if (!minted.ok) {
      return Response.json(
        {
          ok: false,
          configured: minted.configured,
          error: minted.error,
        },
        { status: minted.status },
      );
    }

    const email =
      minted.customerEmail ||
      event.data?.object?.customer_details?.email ||
      event.data?.object?.customer_email ||
      undefined;

    if (email) {
      await recordLead({
        source: "checkout",
        workEmail: email,
        metadata: {
          tier: minted.tier,
          sessionId,
          licenseId: `lic_${sessionId}`,
        },
      }).catch(() => {});
    }

    return Response.json(
      {
        ok: true,
        configured: true,
        received: true,
        eventType: event.type,
        tier: minted.tier,
        licenseId: `lic_${sessionId}`,
      },
      { status: 200 },
    );
  }

  return Response.json(
    {
      ok: true,
      configured: true,
      received: true,
      eventType: event.type,
    },
    { status: 200 },
  );
}

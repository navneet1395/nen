import { createCheckoutSession } from "@/lib/stripe";

interface CheckoutBody {
  tier?: unknown;
  email?: unknown;
}

export async function POST(req: Request) {
  let body: CheckoutBody;
  try {
    body = (await req.json()) as CheckoutBody;
  } catch {
    return Response.json(
      { ok: false, configured: true, error: "Send a valid JSON body." },
      { status: 400 },
    );
  }

  const tier = typeof body.tier === "string" ? body.tier.trim() : "";
  const customerEmail =
    typeof body.email === "string" && body.email.trim().length > 0
      ? body.email.trim()
      : undefined;

  if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(customerEmail)) {
    return Response.json(
      { ok: false, configured: true, error: "Enter a valid email address." },
      { status: 400 },
    );
  }

  let origin: string | undefined;
  try {
    origin = req.headers.get("origin") || new URL(req.url).origin;
  } catch {
    origin = undefined;
  }

  const result = await createCheckoutSession({
    tier,
    customerEmail,
    origin,
  });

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
      sessionId: result.sessionId,
      url: result.url,
    },
    { status: 200 },
  );
}

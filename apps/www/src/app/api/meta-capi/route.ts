import { createHash, randomUUID } from "node:crypto";

const ALLOWED_EVENTS = new Set([
  "ScanCompleted",
  "DemoInteracted",
  "AssessmentBooked",
  "CheckoutStarted",
]);

interface MetaCapiRequestBody {
  eventName?: unknown;
  eventId?: unknown;
  eventSourceUrl?: unknown;
  customData?: unknown;
  userData?: unknown;
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeCustomData(
  value: unknown,
): Record<string, string | number | boolean> | undefined {
  if (!isPlainObject(value)) {
    return undefined;
  }

  const out: Record<string, string | number | boolean> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (
      typeof entry === "string" ||
      (typeof entry === "number" && Number.isFinite(entry)) ||
      typeof entry === "boolean"
    ) {
      out[key] = entry;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export async function POST(req: Request): Promise<Response> {
  let body: MetaCapiRequestBody;
  try {
    const parsed: unknown = await req.json();
    if (!isPlainObject(parsed)) {
      return Response.json(
        { ok: false, error: "Request body must contain a JSON object." },
        { status: 400 },
      );
    }
    body = parsed;
  } catch {
    return Response.json(
      { ok: false, error: "Request body must contain valid JSON." },
      { status: 400 },
    );
  }

  const eventName =
    typeof body.eventName === "string" ? body.eventName.trim() : "";
  if (!ALLOWED_EVENTS.has(eventName)) {
    return Response.json(
      { ok: false, error: "Unsupported eventName value." },
      { status: 400 },
    );
  }

  const pixelId = (
    process.env.META_PIXEL_ID ||
    process.env.NEXT_PUBLIC_META_PIXEL_ID ||
    ""
  ).trim();
  const accessToken = (process.env.META_CAPI_ACCESS_TOKEN || "").trim();

  if (!pixelId || !accessToken) {
    return Response.json(
      {
        ok: false,
        configured: false,
        error:
          "Meta Conversions API requires META_PIXEL_ID and META_CAPI_ACCESS_TOKEN.",
      },
      { status: 503 },
    );
  }

  const eventId =
    typeof body.eventId === "string" && body.eventId.trim().length > 0
      ? body.eventId.trim().slice(0, 128)
      : randomUUID();

  const rawSourceUrl =
    typeof body.eventSourceUrl === "string" ? body.eventSourceUrl.trim() : "";
  const eventSourceUrl = /^https?:\/\//i.test(rawSourceUrl)
    ? rawSourceUrl.slice(0, 1024)
    : "https://withnen.com";

  const userDataInput = isPlainObject(body.userData) ? body.userData : {};
  const rawEmail =
    typeof userDataInput.email === "string" ? userDataInput.email.trim() : "";
  const rawExternalId =
    typeof userDataInput.externalId === "string"
      ? userDataInput.externalId.trim()
      : "";

  const emHash = rawEmail ? sha256Hex(rawEmail.toLowerCase()) : undefined;
  const extHash = rawExternalId ? sha256Hex(rawExternalId) : undefined;

  const forwardedFor = req.headers.get("x-forwarded-for");
  const clientIp =
    forwardedFor?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    undefined;
  const clientUserAgent = req.headers.get("user-agent")?.trim() || undefined;

  const userData: Record<string, string | string[]> = {
    ...(clientIp ? { client_ip_address: clientIp } : {}),
    ...(clientUserAgent ? { client_user_agent: clientUserAgent } : {}),
    ...(emHash ? { em: [emHash] } : {}),
    ...(extHash ? { external_id: [extHash] } : {}),
  };

  const customData = sanitizeCustomData(body.customData);

  const eventObj: Record<string, unknown> = {
    event_name: eventName,
    event_time: Math.floor(Date.now() / 1000),
    action_source: "website",
    event_id: eventId,
    event_source_url: eventSourceUrl,
    user_data: userData,
    ...(customData ? { custom_data: customData } : {}),
  };

  const testEventCode = process.env.META_TEST_EVENT_CODE?.trim();
  const payload: Record<string, unknown> = {
    data: [eventObj],
    ...(testEventCode ? { test_event_code: testEventCode } : {}),
  };

  try {
    const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(accessToken)}`;
    const metaRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });

    const metaJson = (await metaRes.json().catch(() => null)) as {
      events_received?: number;
      fbtrace_id?: string;
      error?: { message?: string };
    } | null;

    if (!metaRes.ok) {
      return Response.json(
        {
          ok: false,
          configured: true,
          error:
            metaJson?.error?.message ||
            `Meta Graph API returned HTTP ${metaRes.status}.`,
        },
        { status: 502 },
      );
    }

    return Response.json({
      ok: true,
      configured: true,
      eventsReceived: metaJson?.events_received ?? 1,
      fbtraceId: metaJson?.fbtrace_id ?? null,
    });
  } catch {
    return Response.json(
      {
        ok: false,
        configured: true,
        error: "Meta Graph API request failed.",
      },
      { status: 502 },
    );
  }
}

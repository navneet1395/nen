import { recordLead, validateWorkEmail } from "@/lib/leads";

interface AssessmentBody {
  name?: unknown;
  workEmail?: unknown;
  company?: unknown;
  stack?: unknown;
  timeline?: unknown;
  notes?: unknown;
}

function cleanField(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

export async function POST(req: Request) {
  let body: AssessmentBody;
  try {
    body = (await req.json()) as AssessmentBody;
  } catch {
    return Response.json(
      {
        ok: false,
        configured: true,
        delivered: false,
        error: "Send a valid JSON body.",
      },
      { status: 400 },
    );
  }

  const rawEmail = typeof body.workEmail === "string" ? body.workEmail : "";
  const emailCheck = validateWorkEmail(rawEmail);
  if (!emailCheck.ok || !emailCheck.normalized) {
    return Response.json(
      {
        ok: false,
        configured: true,
        delivered: false,
        error: emailCheck.error || "Enter a valid work email address.",
      },
      { status: 400 },
    );
  }

  const name = cleanField(body.name, 120);
  const company = cleanField(body.company, 160);
  const stack = cleanField(body.stack, 160);
  const timeline = cleanField(body.timeline, 120);
  const notes = cleanField(body.notes, 1000);

  if (!name || !company || !stack || !timeline) {
    return Response.json(
      {
        ok: false,
        configured: true,
        delivered: false,
        error: "Fill name, company, stack, and timeline.",
      },
      { status: 400 },
    );
  }

  const leadResult = await recordLead({
    source: "pqc-migration",
    workEmail: emailCheck.normalized,
    name,
    company,
    stack,
    timeline,
    ...(notes ? { metadata: { notes } } : {}),
  });

  if (!leadResult.configured) {
    return Response.json(
      {
        ok: false,
        configured: false,
        delivered: false,
        error: leadResult.error,
      },
      { status: 503 },
    );
  }

  if (!leadResult.delivered) {
    return Response.json(
      {
        ok: false,
        configured: true,
        delivered: false,
        error: leadResult.error || "Lead delivery failed.",
      },
      { status: 502 },
    );
  }

  return Response.json(
    {
      ok: true,
      configured: true,
      delivered: true,
      sinks: leadResult.sinks,
    },
    { status: 200 },
  );
}

import {
  analyzeExposures,
  ExposureParseError,
} from "@/lib/exposure-analyzer";
import { probeTlsTarget, TlsProbeError } from "@/lib/tls-probe";

const MAX_SCAN_BODY_BYTES = 614_400; // 600 KB (256 KB spec + 256 KB log + URL)

interface ScanRequestBody {
  url?: unknown;
  specText?: unknown;
  logText?: unknown;
}

export async function POST(req: Request) {
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > MAX_SCAN_BODY_BYTES) {
      return Response.json(
        { ok: false, error: "Request body exceeds the 600 KB scan limit." },
        { status: 400 },
      );
    }
  }

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return Response.json(
      { ok: false, error: "Could not read request body." },
      { status: 400 },
    );
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_SCAN_BODY_BYTES) {
    return Response.json(
      { ok: false, error: "Request body exceeds the 600 KB scan limit." },
      { status: 400 },
    );
  }

  let body: ScanRequestBody;
  try {
    body = JSON.parse(rawBody) as ScanRequestBody;
  } catch {
    return Response.json(
      { ok: false, error: "Request body must contain valid JSON." },
      { status: 400 },
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json(
      { ok: false, error: "Request body must be a JSON object." },
      { status: 400 },
    );
  }

  const url = typeof body.url === "string" ? body.url.trim() : "";
  const specText = typeof body.specText === "string" ? body.specText : "";
  const logText = typeof body.logText === "string" ? body.logText : "";

  if (!url && !specText.trim() && !logText.trim()) {
    return Response.json(
      {
        ok: false,
        error: "Provide a target HTTPS URL, an OpenAPI spec, or log lines.",
      },
      { status: 400 },
    );
  }

  try {
    const tlsProbe = url ? await probeTlsTarget(url) : null;
    const result = analyzeExposures({
      specText: specText.trim() ? specText : null,
      logText: logText.trim() ? logText : null,
      tlsProbe,
    });
    return Response.json({ ok: true, result });
  } catch (err) {
    if (err instanceof TlsProbeError) {
      return Response.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status },
      );
    }
    if (err instanceof ExposureParseError) {
      return Response.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status },
      );
    }
    return Response.json(
      { ok: false, error: "Scan failed due to an unexpected error." },
      { status: 500 },
    );
  }
}

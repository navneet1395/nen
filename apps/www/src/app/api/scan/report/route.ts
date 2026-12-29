import type {
  ExposureFinding,
  ScanResult,
  ScoreBreakdownItem,
  SensitiveCategory,
} from "@/lib/exposure-analyzer";
import { recordLead, validateWorkEmail } from "@/lib/leads";
import { buildCbomJson, buildPdfReport } from "@/lib/report-generator";

const MAX_REPORT_BODY_BYTES = 524_288; // 512 KB
const VALID_CATEGORIES = new Set<SensitiveCategory>([
  "auth",
  "pii_phi",
  "pci",
  "ai_prompt",
]);

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === "object" && !Array.isArray(val));
}

function validateScanResult(raw: unknown): {
  ok: true;
  value: ScanResult;
} | {
  ok: false;
  error: string;
} {
  if (!isPlainObject(raw)) {
    return { ok: false, error: "scanResult must be an object." };
  }

  const score = raw.readinessScore;
  if (
    typeof score !== "number" ||
    !Number.isFinite(score) ||
    score < 0 ||
    score > 100
  ) {
    return {
      ok: false,
      error: "scanResult.readinessScore must stay between 0 and 100.",
    };
  }

  if (!Array.isArray(raw.exposures)) {
    return { ok: false, error: "scanResult.exposures must be an array." };
  }
  if (raw.exposures.length > 200) {
    return {
      ok: false,
      error: "scanResult.exposures must contain at most 200 items.",
    };
  }

  const normalizedExposures: ExposureFinding[] = [];
  for (let i = 0; i < raw.exposures.length; i++) {
    const item = raw.exposures[i];
    if (!isPlainObject(item)) {
      return { ok: false, error: "Each exposure entry must be an object." };
    }
    if (
      typeof item.category !== "string" ||
      !VALID_CATEGORIES.has(item.category as SensitiveCategory)
    ) {
      return { ok: false, error: "Exposure category is invalid." };
    }
    if (item.source !== "openapi" && item.source !== "log") {
      return { ok: false, error: "Exposure source must be openapi or log." };
    }
    if (
      typeof item.location !== "string" ||
      typeof item.field !== "string" ||
      typeof item.sample !== "string" ||
      item.location.length > 512 ||
      item.field.length > 256 ||
      item.sample.length > 256
    ) {
      return { ok: false, error: "Exposure fields are invalid or too long." };
    }
    normalizedExposures.push({
      id: typeof item.id === "string" ? item.id.slice(0, 64) : `exp-${i + 1}`,
      source: item.source,
      category: item.category as SensitiveCategory,
      location: item.location,
      field: item.field,
      sample: item.sample,
      severity: item.severity === "critical" ? "critical" : "high",
      recommendation:
        typeof item.recommendation === "string"
          ? item.recommendation.slice(0, 512)
          : "Add TLS + Nen payload encryption.",
    });
  }

  const rawBreakdown = Array.isArray(raw.scoreBreakdown)
    ? raw.scoreBreakdown
    : [];
  if (rawBreakdown.length > 50) {
    return {
      ok: false,
      error: "scanResult.scoreBreakdown exceeds 50 items.",
    };
  }

  const scoreBreakdown: ScoreBreakdownItem[] = [];
  for (const item of rawBreakdown) {
    if (
      !isPlainObject(item) ||
      typeof item.code !== "string" ||
      typeof item.label !== "string" ||
      typeof item.delta !== "number" ||
      !Number.isFinite(item.delta)
    ) {
      return {
        ok: false,
        error: "scanResult.scoreBreakdown contains an invalid entry.",
      };
    }
    scoreBreakdown.push({
      code: item.code.slice(0, 64),
      label: item.label.slice(0, 256),
      delta: item.delta,
    });
  }

  const targetUrl =
    typeof raw.targetUrl === "string" ? raw.targetUrl.slice(0, 2048) : null;
  const scannedAt =
    typeof raw.scannedAt === "string"
      ? raw.scannedAt.slice(0, 64)
      : new Date().toISOString();

  const summaryRaw = isPlainObject(raw.summary) ? raw.summary : {};
  const exposedCategories = Array.from(
    new Set(normalizedExposures.map((e) => e.category)),
  );

  let sanitizedTlsProbe: ScanResult["tlsProbe"] = null;
  if (raw.tlsProbe !== undefined && raw.tlsProbe !== null) {
    if (!isPlainObject(raw.tlsProbe)) {
      return { ok: false, error: "scanResult.tlsProbe must be an object." };
    }
    const tp = raw.tlsProbe;
    if (!isPlainObject(tp.tls) || !isPlainObject(tp.pqProbe) || !isPlainObject(tp.http)) {
      return {
        ok: false,
        error: "scanResult.tlsProbe must include tls, pqProbe, and http objects.",
      };
    }
    const rawCert = isPlainObject(tp.tls.certificate) ? tp.tls.certificate : null;
    const rawNenHeaders: Record<string, string> = {};
    if (isPlainObject(tp.http.nenHeaders)) {
      for (const [k, v] of Object.entries(tp.http.nenHeaders).slice(0, 20)) {
        if (typeof v === "string") {
          rawNenHeaders[k.slice(0, 64)] = v.slice(0, 256);
        }
      }
    }
    sanitizedTlsProbe = {
      targetUrl: typeof tp.targetUrl === "string" ? tp.targetUrl.slice(0, 2048) : "",
      hostname: typeof tp.hostname === "string" ? tp.hostname.slice(0, 256) : "",
      port: typeof tp.port === "number" && Number.isFinite(tp.port) ? tp.port : 443,
      resolvedIp: typeof tp.resolvedIp === "string" ? tp.resolvedIp.slice(0, 64) : "",
      probedAt:
        typeof tp.probedAt === "string"
          ? tp.probedAt.slice(0, 64)
          : new Date().toISOString(),
      tls: {
        protocol: typeof tp.tls.protocol === "string" ? tp.tls.protocol.slice(0, 32) : null,
        cipherName: typeof tp.tls.cipherName === "string" ? tp.tls.cipherName.slice(0, 128) : null,
        cipherVersion:
          typeof tp.tls.cipherVersion === "string" ? tp.tls.cipherVersion.slice(0, 32) : null,
        authorized: Boolean(tp.tls.authorized),
        authorizationError:
          typeof tp.tls.authorizationError === "string"
            ? tp.tls.authorizationError.slice(0, 256)
            : null,
        certificate: rawCert
          ? {
              subject: typeof rawCert.subject === "string" ? rawCert.subject.slice(0, 256) : null,
              issuer: typeof rawCert.issuer === "string" ? rawCert.issuer.slice(0, 256) : null,
              validFrom:
                typeof rawCert.validFrom === "string" ? rawCert.validFrom.slice(0, 64) : null,
              validTo: typeof rawCert.validTo === "string" ? rawCert.validTo.slice(0, 64) : null,
              daysRemaining:
                typeof rawCert.daysRemaining === "number" &&
                Number.isFinite(rawCert.daysRemaining)
                  ? rawCert.daysRemaining
                  : null,
              fingerprint256:
                typeof rawCert.fingerprint256 === "string"
                  ? rawCert.fingerprint256.slice(0, 128)
                  : null,
            }
          : null,
      },
      pqProbe: {
        recordType:
          tp.pqProbe.recordType === "ServerHello" ||
          tp.pqProbe.recordType === "HelloRetryRequest" ||
          tp.pqProbe.recordType === "Alert"
            ? tp.pqProbe.recordType
            : "Unknown",
        negotiatedVersion:
          typeof tp.pqProbe.negotiatedVersion === "string"
            ? tp.pqProbe.negotiatedVersion.slice(0, 32)
            : null,
        cipherSuite:
          typeof tp.pqProbe.cipherSuite === "string"
            ? tp.pqProbe.cipherSuite.slice(0, 128)
            : null,
        selectedGroupHex:
          typeof tp.pqProbe.selectedGroupHex === "string"
            ? tp.pqProbe.selectedGroupHex.slice(0, 16)
            : null,
        selectedGroupName:
          typeof tp.pqProbe.selectedGroupName === "string"
            ? tp.pqProbe.selectedGroupName.slice(0, 64)
            : null,
        hybridPqSupported: Boolean(tp.pqProbe.hybridPqSupported),
        pqDraft: Boolean(tp.pqProbe.pqDraft),
        keyShareLength:
          typeof tp.pqProbe.keyShareLength === "number" &&
          Number.isFinite(tp.pqProbe.keyShareLength)
            ? tp.pqProbe.keyShareLength
            : null,
        alertDescription:
          typeof tp.pqProbe.alertDescription === "string"
            ? tp.pqProbe.alertDescription.slice(0, 64)
            : null,
      },
      http: {
        reachable: Boolean(tp.http.reachable),
        statusCode:
          typeof tp.http.statusCode === "number" && Number.isFinite(tp.http.statusCode)
            ? tp.http.statusCode
            : null,
        server: typeof tp.http.server === "string" ? tp.http.server.slice(0, 128) : null,
        cfRay: typeof tp.http.cfRay === "string" ? tp.http.cfRay.slice(0, 128) : null,
        via: typeof tp.http.via === "string" ? tp.http.via.slice(0, 128) : null,
        nenHeaders: rawNenHeaders,
        nenEndpointDetected: Boolean(tp.http.nenEndpointDetected),
        error: typeof tp.http.error === "string" ? tp.http.error.slice(0, 256) : null,
      },
    };
  }

  const normalized: ScanResult = {
    targetUrl,
    tlsProbe: sanitizedTlsProbe,
    readinessScore: score,
    scoreBreakdown,
    exposures: normalizedExposures,
    summary: {
      totalExposures: normalizedExposures.length,
      exposedCategories,
      exposedOpenApiRoutes:
        typeof summaryRaw.exposedOpenApiRoutes === "number" &&
        Number.isFinite(summaryRaw.exposedOpenApiRoutes)
          ? summaryRaw.exposedOpenApiRoutes
          : 0,
      exposedLogFindings:
        typeof summaryRaw.exposedLogFindings === "number" &&
        Number.isFinite(summaryRaw.exposedLogFindings)
          ? summaryRaw.exposedLogFindings
          : 0,
      openapiOperationsChecked:
        typeof summaryRaw.openapiOperationsChecked === "number" &&
        Number.isFinite(summaryRaw.openapiOperationsChecked)
          ? summaryRaw.openapiOperationsChecked
          : 0,
      logLinesChecked:
        typeof summaryRaw.logLinesChecked === "number" &&
        Number.isFinite(summaryRaw.logLinesChecked)
          ? summaryRaw.logLinesChecked
          : 0,
    },
    scannedAt,
  };

  return { ok: true, value: normalized };
}

export async function POST(req: Request) {
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > MAX_REPORT_BODY_BYTES) {
      return Response.json(
        { ok: false, error: "Request body exceeds the 512 KB limit." },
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

  if (Buffer.byteLength(rawBody, "utf8") > MAX_REPORT_BODY_BYTES) {
    return Response.json(
      { ok: false, error: "Request body exceeds the 512 KB limit." },
      { status: 400 },
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawBody);
    if (!isPlainObject(parsed)) {
      return Response.json(
        { ok: false, error: "Request body must be a JSON object." },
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

  const rawEmail = typeof body.workEmail === "string" ? body.workEmail : "";
  const emailCheck = validateWorkEmail(rawEmail);
  if (!emailCheck.ok || !emailCheck.normalized) {
    return Response.json(
      { ok: false, error: emailCheck.error ?? "Use a work email address." },
      { status: 400 },
    );
  }

  const scanCheck = validateScanResult(body.scanResult);
  if (!scanCheck.ok) {
    return Response.json(
      { ok: false, error: scanCheck.error },
      { status: 400 },
    );
  }

  const company =
    typeof body.company === "string" && body.company.trim()
      ? body.company.trim().slice(0, 160)
      : undefined;

  const scanResult = scanCheck.value;
  const leadResult = await recordLead({
    source: "scan-report",
    workEmail: emailCheck.normalized,
    company,
    metadata: {
      readinessScore: scanResult.readinessScore,
      targetUrl: scanResult.targetUrl,
      totalExposures: scanResult.summary.totalExposures,
      hybridPqSupported: Boolean(
        scanResult.tlsProbe?.pqProbe.hybridPqSupported,
      ),
      nenEndpointDetected: Boolean(
        scanResult.tlsProbe?.http.nenEndpointDetected,
      ),
    },
  });

  if (!leadResult.configured) {
    return Response.json(
      {
        ok: false,
        configured: false,
        delivered: false,
        error:
          leadResult.error ??
          "Lead delivery requires LEADS_WEBHOOK_URL, RESEND_API_KEY + LEADS_TO_EMAIL, or REDIS_URL.",
      },
      { status: 503 },
    );
  }

  if (!leadResult.ok || !leadResult.delivered) {
    return Response.json(
      {
        ok: false,
        configured: true,
        delivered: false,
        error: leadResult.error ?? "Lead delivery failed.",
      },
      { status: 502 },
    );
  }

  const cbom = buildCbomJson(scanResult);
  const pdfBuffer = buildPdfReport(scanResult);

  return Response.json({
    ok: true,
    configured: true,
    delivered: true,
    cbom,
    pdfBase64: pdfBuffer.toString("base64"),
  });
}

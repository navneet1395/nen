"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  Globe,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ScanResult } from "@/lib/exposure-analyzer";
import { trackMetaEvent } from "@/lib/meta-events";

const MAX_CLIENT_BYTES = 262_144;

const SAMPLE_OPENAPI_YAML = `openapi: 3.0.3
info:
  title: Checkout and AI API
  version: 1.0.0
paths:
  /v1/payments/charge:
    post:
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                cardNumber: { type: string }
                cvv: { type: string }
                email: { type: string }
  /v1/ai/chat:
    post:
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                apiKey: { type: string }
                systemPrompt: { type: string }
                messages: { type: array }`;

const SAMPLE_LOG_TEXT = `2026-06-30T10:15:02Z POST /v1/payments/charge status=200 email=alice@acme.example cardNumber=4111222233334444
{"ts":"2026-06-30T10:15:05Z","method":"POST","path":"/v1/ai/chat","apiKey":"sk-live-998877665544","prompt":"Summarize patient record 4412"}`;

interface ReportResponse {
  ok: boolean;
  configured?: boolean;
  delivered?: boolean;
  error?: string;
  cbom?: Record<string, unknown>;
  pdfBase64?: string;
}

export function ScanWorkbench() {
  const [url, setUrl] = useState("");
  const [specText, setSpecText] = useState("");
  const [logText, setLogText] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);

  const [workEmail, setWorkEmail] = useState("");
  const [company, setCompany] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [reportData, setReportData] = useState<{
    cbom: Record<string, unknown>;
    pdfBase64: string;
  } | null>(null);

  const handleFileUpload = async (
    event: ChangeEvent<HTMLInputElement>,
    setter: (value: string) => void,
    label: string,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_CLIENT_BYTES) {
      setScanError(`${label} file exceeds the 256 KB limit.`);
      return;
    }
    const text = await file.text();
    setter(text);
    setScanError(null);
  };

  const handleRunScan = async (event: FormEvent) => {
    event.preventDefault();
    setScanError(null);
    setExportError(null);
    setReportData(null);

    if (!url.trim() && !specText.trim() && !logText.trim()) {
      setScanError("Enter an HTTPS URL, an OpenAPI spec, or log lines.");
      return;
    }

    setScanning(true);
    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: url.trim() || undefined,
          specText: specText.trim() ? specText : undefined,
          logText: logText.trim() ? logText : undefined,
        }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        result?: ScanResult;
        error?: string;
      };
      if (!response.ok || !payload.ok || !payload.result) {
        setScanError(payload.error ?? "Scan request failed.");
        return;
      }

      setResult(payload.result);
      void trackMetaEvent("ScanCompleted", {
        customData: { score: payload.result.readinessScore },
      });
    } catch {
      setScanError("Network error stopped the scan request.");
    } finally {
      setScanning(false);
    }
  };

  const handleRequestReport = async (event: FormEvent) => {
    event.preventDefault();
    if (!result) return;
    setExportError(null);
    setExporting(true);

    try {
      const response = await fetch("/api/scan/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workEmail,
          company: company.trim() || undefined,
          scanResult: result,
        }),
      });
      const payload = (await response.json()) as ReportResponse;
      if (!response.ok || !payload.ok || !payload.cbom || !payload.pdfBase64) {
        setExportError(
          payload.error ?? "Report export did not complete.",
        );
        return;
      }
      setReportData({
        cbom: payload.cbom,
        pdfBase64: payload.pdfBase64,
      });
    } catch {
      setExportError("Network error stopped the report request.");
    } finally {
      setExporting(false);
    }
  };

  const downloadCbom = () => {
    if (!reportData) return;
    const blob = new Blob([JSON.stringify(reportData.cbom, null, 2)], {
      type: "application/json",
    });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = "nen-cbom.json";
    link.click();
    URL.revokeObjectURL(href);
  };

  const downloadPdf = () => {
    if (!reportData) return;
    const binary = atob(reportData.pdfBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: "application/pdf" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = "nen-readiness-report.pdf";
    link.click();
    URL.revokeObjectURL(href);
  };

  const scoreTone =
    !result
      ? "text-foreground"
      : result.readinessScore >= 80
        ? "text-emerald-500 dark:text-emerald-400"
        : result.readinessScore >= 50
          ? "text-amber-500 dark:text-amber-400"
          : "text-destructive";

  return (
    <div className="max-w-6xl mx-auto px-4 pb-24 space-y-8">
      <form onSubmit={handleRunScan} className="space-y-6">
        <Card className="glass-strong border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Globe className="size-5 text-primary" />
              1. Live TLS and Hybrid PQ Probe
            </CardTitle>
            <CardDescription>
              Enter an HTTPS endpoint. The probe checks TLS 1.3, X25519MLKEM768
              key shares, certificates, and Nen headers.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <label
              htmlFor="scan-url"
              className="block text-xs font-medium text-muted-foreground"
            >
              Target HTTPS URL
            </label>
            <input
              id="scan-url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://api.example.com"
              className="w-full rounded-lg border border-border bg-background/70 px-3.5 py-2.5 text-sm font-mono text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </CardContent>
        </Card>

        <div className="grid md:grid-cols-2 gap-6">
          <Card className="glass border-border">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileText className="size-4 text-primary" />
                  2. OpenAPI 3.x or Swagger 2.0 Spec
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setSpecText(SAMPLE_OPENAPI_YAML)}
                  >
                    Load sample
                  </Button>
                  <label className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer">
                    <Upload className="size-3" />
                    Upload
                    <input
                      type="file"
                      accept=".json,.yaml,.yml"
                      className="sr-only"
                      onChange={(e) =>
                        void handleFileUpload(e, setSpecText, "OpenAPI")
                      }
                    />
                  </label>
                </div>
              </div>
              <CardDescription>
                Paste JSON or YAML up to 256 KB. The analyzer finds plaintext
                auth, PII, PCI, and AI fields.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <textarea
                aria-label="OpenAPI specification text"
                value={specText}
                onChange={(e) => setSpecText(e.target.value)}
                rows={10}
                placeholder="Paste OpenAPI JSON or YAML here..."
                className="w-full rounded-lg border border-border bg-background/70 p-3 text-xs font-mono text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </CardContent>
          </Card>

          <Card className="glass border-border">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lock className="size-4 text-primary" />
                  3. API or Proxy Log Snippet
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setLogText(SAMPLE_LOG_TEXT)}
                  >
                    Load sample
                  </Button>
                  <label className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer">
                    <Upload className="size-3" />
                    Upload
                    <input
                      type="file"
                      accept=".log,.txt,.json"
                      className="sr-only"
                      onChange={(e) =>
                        void handleFileUpload(e, setLogText, "Log")
                      }
                    />
                  </label>
                </div>
              </div>
              <CardDescription>
                Paste JSON or HTTP log lines up to 256 KB. The analyzer redacts
                leaked values automatically.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <textarea
                aria-label="API or proxy log snippet"
                value={logText}
                onChange={(e) => setLogText(e.target.value)}
                rows={10}
                placeholder="Paste HTTP, JSON, or key-value log lines here..."
                className="w-full rounded-lg border border-border bg-background/70 p-3 text-xs font-mono text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </CardContent>
          </Card>
        </div>

        {scanError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            <AlertTriangle className="size-4 mt-0.5 shrink-0" />
            <span>{scanError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground">
            TLS protects the channel. Nen keeps payloads ciphertext between
            endpoints while endpoints hold plaintext by design.
          </p>
          <Button
            type="submit"
            size="lg"
            disabled={scanning}
            className="glow-blue-sm hover:glow-blue font-semibold px-6"
          >
            {scanning ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Scanning...
              </>
            ) : (
              <>
                Run Readiness Scan
                <ArrowRight className="size-4" />
              </>
            )}
          </Button>
        </div>
      </form>

      {result && (
        <div className="space-y-6 pt-4">
          <div className="grid md:grid-cols-3 gap-6">
            <Card className="glass-strong border-border">
              <CardHeader>
                <CardTitle className="text-sm text-muted-foreground">
                  Post-Quantum Readiness Score
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-baseline gap-2">
                  <span className={`text-5xl font-extrabold ${scoreTone}`}>
                    {result.readinessScore}
                  </span>
                  <span className="text-sm text-muted-foreground">/ 100</span>
                </div>
                <div className="space-y-2 text-xs">
                  {result.scoreBreakdown.length === 0 ? (
                    <p className="text-emerald-500 dark:text-emerald-400">
                      All transport and payload checks passed.
                    </p>
                  ) : (
                    result.scoreBreakdown.map((item) => (
                      <div
                        key={item.code}
                        className="flex items-start justify-between gap-2 border-t border-border/60 pt-2"
                      >
                        <span className="text-muted-foreground">
                          {item.label}
                        </span>
                        <span className="font-mono font-semibold text-destructive shrink-0">
                          {item.delta}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="glass border-border md:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  {result.tlsProbe?.pqProbe.hybridPqSupported ? (
                    <ShieldCheck className="size-5 text-emerald-500 dark:text-emerald-400" />
                  ) : (
                    <ShieldAlert className="size-5 text-amber-500 dark:text-amber-400" />
                  )}
                  TLS and Hybrid PQ Inspection
                </CardTitle>
                <CardDescription>
                  {result.tlsProbe
                    ? `Pinned TCP and TLS checks to ${result.tlsProbe.resolvedIp}:${result.tlsProbe.port}.`
                    : "Supply an HTTPS URL above to inspect live TLS and X25519MLKEM768 key shares."}
                </CardDescription>
              </CardHeader>
              {result.tlsProbe && (
                <CardContent className="grid sm:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-lg border border-border/70 bg-background/50 p-3 space-y-1.5">
                    <div className="text-muted-foreground">Negotiated TLS</div>
                    <div className="font-mono font-semibold text-foreground">
                      {result.tlsProbe.tls.protocol ?? "Unknown"} /{" "}
                      {result.tlsProbe.tls.cipherName ?? "Unknown"}
                    </div>
                    <div className="text-muted-foreground">
                      Cert trust:{" "}
                      {result.tlsProbe.tls.authorized ? "Valid" : "Untrusted"}
                      {result.tlsProbe.tls.certificate?.daysRemaining !== null &&
                      result.tlsProbe.tls.certificate?.daysRemaining !== undefined
                        ? ` (${result.tlsProbe.tls.certificate.daysRemaining}d left)`
                        : ""}
                    </div>
                  </div>

                  <div className="rounded-lg border border-border/70 bg-background/50 p-3 space-y-1.5">
                    <div className="text-muted-foreground">
                      RFC 8446 Key Share
                    </div>
                    <div className="font-mono font-semibold text-foreground">
                      {result.tlsProbe.pqProbe.selectedGroupName ?? "None"} (
                      {result.tlsProbe.pqProbe.selectedGroupHex ?? "n/a"})
                    </div>
                    <div className="text-muted-foreground">
                      Record: {result.tlsProbe.pqProbe.recordType} | Hybrid PQ:{" "}
                      {result.tlsProbe.pqProbe.hybridPqSupported
                        ? "Supported"
                        : "Not detected"}
                    </div>
                  </div>

                  <div className="rounded-lg border border-border/70 bg-background/50 p-3 space-y-1.5 sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-muted-foreground">
                        Application-Layer Nen Endpoint
                      </span>
                      <span className="font-mono font-semibold text-foreground">
                        {result.tlsProbe.http.nenEndpointDetected
                          ? "Detected (TLS + Nen)"
                          : "Not detected"}
                      </span>
                    </div>
                    <div className="text-muted-foreground font-mono truncate">
                      Server: {result.tlsProbe.http.server ?? "none"} | CF-Ray:{" "}
                      {result.tlsProbe.http.cfRay ?? "none"} | Via:{" "}
                      {result.tlsProbe.http.via ?? "none"}
                    </div>
                  </div>
                </CardContent>
              )}
            </Card>
          </div>

          <Card className="glass border-border">
            <CardHeader>
              <CardTitle className="text-base">
                Plaintext Payload Exposures ({result.summary.totalExposures})
              </CardTitle>
              <CardDescription>
                Checked {result.summary.openapiOperationsChecked} OpenAPI
                operations and {result.summary.logLinesChecked} log lines.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {result.exposures.length === 0 ? (
                <div className="flex items-center gap-2 text-sm text-emerald-500 dark:text-emerald-400">
                  <CheckCircle2 className="size-4" />
                  No plaintext sensitive fields matched in your input.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="py-2 pr-3">Category</th>
                        <th className="py-2 pr-3">Source</th>
                        <th className="py-2 pr-3">Location</th>
                        <th className="py-2 pr-3">Field</th>
                        <th className="py-2 pr-3">Sample</th>
                        <th className="py-2">Guidance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.exposures.map((item) => (
                        <tr
                          key={item.id}
                          className="border-b border-border/50 align-top"
                        >
                          <td className="py-2.5 pr-3 font-mono font-semibold uppercase text-primary">
                            {item.category}
                          </td>
                          <td className="py-2.5 pr-3 font-mono">
                            {item.source}
                          </td>
                          <td className="py-2.5 pr-3 font-mono">
                            {item.location}
                          </td>
                          <td className="py-2.5 pr-3 font-mono font-medium">
                            {item.field}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-muted-foreground">
                            {item.sample}
                          </td>
                          <td className="py-2.5 text-muted-foreground">
                            {item.recommendation}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="glass-strong border-primary/25">
            <CardHeader>
              <CardTitle className="text-base">
                Export CycloneDX 1.5 CBOM and PDF Report
              </CardTitle>
              <CardDescription>
                Enter your work email to unlock the CycloneDX 1.5 JSON
                and PDF readiness report.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={handleRequestReport}
                className="grid sm:grid-cols-3 gap-3 items-end"
              >
                <div>
                  <label
                    htmlFor="report-work-email"
                    className="block text-xs font-medium text-muted-foreground mb-1"
                  >
                    Work email
                  </label>
                  <input
                    id="report-work-email"
                    type="email"
                    required
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                    placeholder="security@company.com"
                    className="w-full rounded-lg border border-border bg-background/70 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
                <div>
                  <label
                    htmlFor="report-company"
                    className="block text-xs font-medium text-muted-foreground mb-1"
                  >
                    Company (optional)
                  </label>
                  <input
                    id="report-company"
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Acme Corp"
                    className="w-full rounded-lg border border-border bg-background/70 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
                <Button type="submit" disabled={exporting} className="h-9">
                  {exporting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    "Unlock CBOM & PDF"
                  )}
                </Button>
              </form>

              {exportError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
                >
                  <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                  <span>{exportError}</span>
                </div>
              )}

              {reportData && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                  <span className="text-xs font-medium text-foreground">
                    Your CycloneDX 1.5 CBOM and PDF report are ready.
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={downloadCbom}
                    >
                      <Download className="size-3.5" />
                      Download CBOM (.json)
                    </Button>
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      onClick={downloadPdf}
                    >
                      <Download className="size-3.5" />
                      Download Report (.pdf)
                    </Button>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-border/60 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
                <span>
                  Need help deploying TLS + Nen across your APIs or AI gateway?
                </span>
                <Link
                  href="/pqc-migration"
                  className={buttonVariants({ variant: "link", size: "xs" })}
                >
                  Book a PQC Migration Review
                  <ArrowRight className="size-3" />
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

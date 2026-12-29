import crypto from "node:crypto";
import type { ScanResult } from "./exposure-analyzer";

export interface CbomComponent {
  type: string;
  "bom-ref": string;
  name: string;
  version?: string;
  description?: string;
  properties?: Array<{ name: string; value: string }>;
}

export interface CycloneDxCbom {
  bomFormat: "CycloneDX";
  specVersion: "1.5";
  serialNumber: string;
  version: number;
  metadata: {
    timestamp: string;
    tools: {
      components: Array<{
        type: string;
        name: string;
        version: string;
      }>;
    };
    component?: {
      type: string;
      "bom-ref": string;
      name: string;
    };
  };
  components: CbomComponent[];
  properties: Array<{ name: string; value: string }>;
}

export function buildCbomJson(scanResult: ScanResult): CycloneDxCbom {
  const timestamp = scanResult.scannedAt || new Date().toISOString();
  const components: CbomComponent[] = [];

  if (scanResult.tlsProbe) {
    const tlsProbe = scanResult.tlsProbe;
    components.push({
      type: "cryptographic-asset",
      "bom-ref": "tls-channel",
      name: tlsProbe.tls.protocol ?? tlsProbe.pqProbe.negotiatedVersion ?? "TLS",
      description: "Negotiated transport channel protocol and cipher suite.",
      properties: [
        {
          name: "nen:cipherSuite",
          value:
            tlsProbe.tls.cipherName ??
            tlsProbe.pqProbe.cipherSuite ??
            "unknown",
        },
        {
          name: "nen:certificateAuthorized",
          value: String(tlsProbe.tls.authorized),
        },
        {
          name: "nen:resolvedIp",
          value: tlsProbe.resolvedIp,
        },
      ],
    });

    components.push({
      type: "cryptographic-asset",
      "bom-ref": "tls-key-exchange",
      name: tlsProbe.pqProbe.selectedGroupName ?? "unknown-kex-group",
      description: "TLS 1.3 key exchange group observed during ClientHello probe.",
      properties: [
        {
          name: "nen:groupHex",
          value: tlsProbe.pqProbe.selectedGroupHex ?? "none",
        },
        {
          name: "nen:hybridPqSupported",
          value: String(tlsProbe.pqProbe.hybridPqSupported),
        },
        {
          name: "nen:pqDraft",
          value: String(tlsProbe.pqProbe.pqDraft),
        },
        {
          name: "nen:recordType",
          value: tlsProbe.pqProbe.recordType,
        },
      ],
    });

    if (tlsProbe.tls.certificate) {
      components.push({
        type: "cryptographic-asset",
        "bom-ref": "x509-leaf-certificate",
        name: tlsProbe.tls.certificate.subject ?? tlsProbe.hostname,
        description: "Leaf X.509 certificate presented by target host.",
        properties: [
          {
            name: "nen:issuer",
            value: tlsProbe.tls.certificate.issuer ?? "unknown",
          },
          {
            name: "nen:validTo",
            value: tlsProbe.tls.certificate.validTo ?? "unknown",
          },
          {
            name: "nen:fingerprint256",
            value: tlsProbe.tls.certificate.fingerprint256 ?? "unknown",
          },
        ],
      });
    }

    if (tlsProbe.http.nenEndpointDetected) {
      components.push({
        type: "cryptographic-asset",
        "bom-ref": "nen-payload-layer",
        name: "NEN-PROTOCOL-V3",
        description:
          "Application-layer payload encryption active on top of TLS.",
        properties: Object.entries(tlsProbe.http.nenHeaders).map(
          ([k, v]) => ({
            name: `nen:header:${k}`,
            value: v,
          }),
        ),
      });
    }
  }

  for (const exposure of scanResult.exposures.slice(0, 200)) {
    components.push({
      type: "data",
      "bom-ref": `exposure-${exposure.id}`,
      name: `${exposure.source}:${exposure.location}:${exposure.field}`,
      description: `Plaintext ${exposure.category} exposure candidate.`,
      properties: [
        { name: "nen:category", value: exposure.category },
        { name: "nen:severity", value: exposure.severity },
        { name: "nen:sample", value: exposure.sample },
      ],
    });
  }

  return {
    bomFormat: "CycloneDX",
    specVersion: "1.5",
    serialNumber: `urn:uuid:${crypto.randomUUID()}`,
    version: 1,
    metadata: {
      timestamp,
      tools: {
        components: [
          {
            type: "application",
            name: "Nen Post-Quantum Readiness Scanner",
            version: "1.0.0",
          },
        ],
      },
      ...(scanResult.targetUrl
        ? {
            component: {
              type: "application",
              "bom-ref": "target-endpoint",
              name: scanResult.targetUrl,
            },
          }
        : {}),
    },
    components,
    properties: [
      {
        name: "nen:readinessScore",
        value: String(scanResult.readinessScore),
      },
      {
        name: "nen:targetUrl",
        value: scanResult.targetUrl ?? "none",
      },
      {
        name: "nen:hybridPqSupported",
        value: String(Boolean(scanResult.tlsProbe?.pqProbe.hybridPqSupported)),
      },
      {
        name: "nen:nenEndpointDetected",
        value: String(Boolean(scanResult.tlsProbe?.http.nenEndpointDetected)),
      },
      {
        name: "nen:exposedCategories",
        value: scanResult.summary.exposedCategories.join(",") || "none",
      },
      {
        name: "nen:totalExposures",
        value: String(scanResult.summary.totalExposures),
      },
    ],
  };
}

export function sanitizePdfAscii(input: string): string {
  return input.replace(/[^\x20-\x7E]/g, " ");
}

export function escapePdfText(input: string): string {
  const ascii = sanitizePdfAscii(input);
  return ascii
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = sanitizePdfAscii(text).trim();
  if (!clean) return [""];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        lines.push(current);
        current = "";
      }
      for (let i = 0; i < word.length; i += maxChars) {
        lines.push(word.slice(i, i + maxChars));
      }
      continue;
    }
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxChars) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

interface PdfLine {
  font: "F1" | "F2" | "F3";
  size: number;
  text: string;
  gapAfter?: number;
}

export function buildPdfReport(scanResult: ScanResult): Buffer {
  const lines: PdfLine[] = [];
  const pushLines = (
    text: string,
    font: "F1" | "F2" | "F3" = "F1",
    size = 10,
    maxChars = 88,
    gapAfter = 0,
  ) => {
    const wrapped = wrapText(text, maxChars);
    wrapped.forEach((lineText, idx) => {
      lines.push({
        font,
        size,
        text: lineText,
        gapAfter: idx === wrapped.length - 1 ? gapAfter : 0,
      });
    });
  };

  pushLines("Nen Post-Quantum Readiness Report", "F2", 18, 60, 6);
  pushLines(
    `Generated: ${scanResult.scannedAt || new Date().toISOString()}`,
    "F1",
    10,
    88,
    2,
  );
  pushLines(
    `Target URL: ${scanResult.targetUrl ?? "Not provided (spec/log analysis only)"}`,
    "F1",
    10,
    88,
    4,
  );
  pushLines(
    `Post-Quantum Readiness Score: ${scanResult.readinessScore} / 100`,
    "F2",
    14,
    70,
    8,
  );

  pushLines("1. Score Breakdown", "F2", 12, 75, 4);
  if (scanResult.scoreBreakdown.length === 0) {
    pushLines("No deductions recorded. Target passed all checks.", "F1", 10, 88, 6);
  } else {
    for (const item of scanResult.scoreBreakdown) {
      pushLines(`[${item.delta}] ${item.label} (${item.code})`, "F3", 9, 86, 2);
    }
    lines.push({ font: "F1", size: 10, text: "", gapAfter: 4 });
  }

  pushLines("2. Transport & Hybrid PQ Probe", "F2", 12, 75, 4);
  if (scanResult.tlsProbe) {
    const t = scanResult.tlsProbe;
    pushLines(
      `Resolved IP: ${t.resolvedIp}:${t.port} | TLS Protocol: ${t.tls.protocol ?? "unknown"} | Cipher: ${t.tls.cipherName ?? "unknown"}`,
      "F1",
      10,
      88,
      2,
    );
    pushLines(
      `Key Exchange Group: ${t.pqProbe.selectedGroupName ?? "unknown"} (${t.pqProbe.selectedGroupHex ?? "none"}) | Hybrid PQ: ${t.pqProbe.hybridPqSupported ? "Yes" : "No"}`,
      "F1",
      10,
      88,
      2,
    );
    pushLines(
      `Certificate Trusted: ${t.tls.authorized ? "Yes" : "No"} | Subject: ${t.tls.certificate?.subject ?? "unknown"}`,
      "F1",
      10,
      88,
      2,
    );
    pushLines(
      `Application-Layer Nen Endpoint: ${t.http.nenEndpointDetected ? "Detected" : "Not detected"} | Server: ${t.http.server ?? "unknown"}`,
      "F1",
      10,
      88,
      8,
    );
  } else {
    pushLines("No HTTPS target URL supplied for live TLS probing.", "F1", 10, 88, 8);
  }

  pushLines("3. Plaintext Payload Exposures", "F2", 12, 75, 4);
  pushLines(
    `Total findings: ${scanResult.summary.totalExposures} | Categories: ${scanResult.summary.exposedCategories.join(", ") || "none"}`,
    "F1",
    10,
    88,
    4,
  );
  if (scanResult.exposures.length === 0) {
    pushLines("No plaintext sensitive fields matched in supplied inputs.", "F1", 10, 88, 6);
  } else {
    for (const exp of scanResult.exposures.slice(0, 60)) {
      pushLines(
        `[${exp.category.toUpperCase()}] (${exp.source}) ${exp.location} -> ${exp.field} | sample: ${exp.sample}`,
        "F3",
        9,
        86,
        2,
      );
    }
    if (scanResult.exposures.length > 60) {
      pushLines(
        `... ${scanResult.exposures.length - 60} additional findings appear in the JSON CBOM export.`,
        "F1",
        9,
        88,
        6,
      );
    }
  }

  pushLines("4. Remediation Guidance (TLS + Nen)", "F2", 12, 75, 4);
  pushLines(
    "TLS protects the public transit channel. Add Nen (ML-KEM-768 + ChaCha20-Poly1305) so API payloads stay ciphertext past TLS termination.",
    "F1",
    10,
    88,
    2,
  );
  pushLines(
    "Endpoints hold plaintext by design. Intermediaries, proxies, CDNs, and log drains see only ciphertext.",
    "F1",
    10,
    88,
    2,
  );
  pushLines(
    "Book a PQC architecture review at https://withnen.com/pqc-migration.",
    "F1",
    10,
    88,
    2,
  );

  // Paginate lines onto US Letter (612 x 792)
  const pages: string[] = [];
  let y = 744;
  let streamOps: string[] = [];

  const flushPage = () => {
    if (streamOps.length > 0) {
      pages.push(streamOps.join("\n"));
      streamOps = [];
    }
    y = 744;
  };

  for (const item of lines) {
    const lineHeight = item.size + 4 + (item.gapAfter ?? 0);
    if (y - lineHeight < 52) {
      flushPage();
    }
    if (item.text.length > 0) {
      const escaped = escapePdfText(item.text);
      streamOps.push(
        `BT /${item.font} ${item.size} Tf 50 ${y} Td (${escaped}) Tj ET`,
      );
    }
    y -= lineHeight;
  }
  flushPage();

  if (pages.length === 0) {
    pages.push("BT /F1 12 Tf 50 744 Td (Nen Readiness Report) Tj ET");
  }

  // Assemble PDF objects with exact byte offsets
  const parts: Buffer[] = [];
  const offsets: number[] = [0]; // index 0 unused placeholder
  let currentOffset = 0;

  const pushRaw = (chunk: string | Buffer) => {
    const buf = typeof chunk === "string" ? Buffer.from(chunk, "latin1") : chunk;
    parts.push(buf);
    currentOffset += buf.length;
  };

  const pushObject = (objNum: number, body: string) => {
    offsets[objNum] = currentOffset;
    pushRaw(`${objNum} 0 obj\n${body}\nendobj\n`);
  };

  // PDF 1.4 binary header
  pushRaw(Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a])); // %PDF-1.4\n
  pushRaw(Buffer.from([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // %binary\n

  const pageObjStart = 6;
  const kidsRefs: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    kidsRefs.push(`${pageObjStart + i * 2} 0 R`);
  }

  pushObject(1, "<< /Type /Catalog /Pages 2 0 R >>");
  pushObject(
    2,
    `<< /Type /Pages /Kids [${kidsRefs.join(" ")}] /Count ${pages.length} >>`,
  );
  pushObject(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  pushObject(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  pushObject(5, "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>");

  for (let i = 0; i < pages.length; i++) {
    const pageObjNum = pageObjStart + i * 2;
    const contentObjNum = pageObjNum + 1;
    const streamData = pages[i];
    const streamByteLen = Buffer.byteLength(streamData, "latin1");

    pushObject(
      pageObjNum,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentObjNum} 0 R >>`,
    );
    pushObject(
      contentObjNum,
      `<< /Length ${streamByteLen} >>\nstream\n${streamData}\nendstream`,
    );
  }

  const totalObjects = offsets.length;
  const xrefStart = currentOffset;

  pushRaw(`xref\n0 ${totalObjects}\n`);
  pushRaw("0000000000 65535 f \n");
  for (let i = 1; i < totalObjects; i++) {
    const off = offsets[i].toString().padStart(10, "0");
    pushRaw(`${off} 00000 n \n`);
  }

  pushRaw(
    `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`,
  );

  return Buffer.concat(parts);
}

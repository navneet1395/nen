import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import tls from "node:tls";
import { loadWwwModule, makeNextRequest, withEnv } from "./helpers.mjs";

const UNSET_LEAD_ENV = {
  LEADS_WEBHOOK_URL: undefined,
  LEADS_WEBHOOK_TOKEN: undefined,
  RESEND_API_KEY: undefined,
  LEADS_TO_EMAIL: undefined,
  LEADS_FROM_EMAIL: undefined,
  REDIS_URL: undefined,
};

function parseClientHelloKeyShares(buf) {
  assert.ok(buf.length >= 9, "TLS record too short");
  assert.equal(buf[0], 0x16, "Expected TLS Handshake record (0x16)");
  const recLen = buf.readUInt16BE(3);
  assert.ok(buf.length >= 5 + recLen, "Incomplete TLS record");
  const hs = buf.subarray(5, 5 + recLen);
  assert.equal(hs[0], 0x01, "Expected ClientHello (0x01)");
  const hsLen = (hs[1] << 16) | (hs[2] << 8) | hs[3];
  const body = hs.subarray(4, 4 + hsLen);

  let offset = 2 + 32; // legacy_version + random
  const sidLen = body[offset++];
  offset += sidLen;
  const csLen = body.readUInt16BE(offset);
  offset += 2 + csLen;
  const cmLen = body[offset++];
  offset += cmLen;
  const extTotalLen = body.readUInt16BE(offset);
  offset += 2;

  const extEnd = offset + extTotalLen;
  const shares = [];
  while (offset + 4 <= extEnd) {
    const extType = body.readUInt16BE(offset);
    const extLen = body.readUInt16BE(offset + 2);
    offset += 4;
    const extData = body.subarray(offset, offset + extLen);
    offset += extLen;
    if (extType === 0x0033) {
      const listLen = extData.readUInt16BE(0);
      let p = 2;
      while (p + 4 <= 2 + listLen) {
        const group = extData.readUInt16BE(p);
        const keyLen = extData.readUInt16BE(p + 2);
        p += 4;
        const keyData = extData.subarray(p, p + keyLen);
        p += keyLen;
        shares.push({ group, keyLen, keyData });
      }
    }
  }
  return { sessionId: body.subarray(35, 35 + sidLen), shares };
}

function buildServerHelloRecord({ random, sessionId, group, isHelloRetryRequest = false }) {
  const svExt = Buffer.from([0x00, 0x2b, 0x00, 0x02, 0x03, 0x04]);
  let ksExt;
  if (isHelloRetryRequest) {
    ksExt = Buffer.alloc(6);
    ksExt.writeUInt16BE(0x0033, 0);
    ksExt.writeUInt16BE(2, 2);
    ksExt.writeUInt16BE(group, 4);
  } else {
    const dummyShare = Buffer.alloc(32, 0x42);
    ksExt = Buffer.alloc(4 + 4 + dummyShare.length);
    ksExt.writeUInt16BE(0x0033, 0);
    ksExt.writeUInt16BE(4 + dummyShare.length, 2);
    ksExt.writeUInt16BE(group, 4);
    ksExt.writeUInt16BE(dummyShare.length, 6);
    dummyShare.copy(ksExt, 8);
  }

  const exts = Buffer.concat([svExt, ksExt]);
  const sid = sessionId ?? Buffer.alloc(0);
  const body = Buffer.alloc(2 + 32 + 1 + sid.length + 2 + 1 + 2 + exts.length);
  let p = 0;
  body.writeUInt16BE(0x0303, p);
  p += 2;
  random.copy(body, p);
  p += 32;
  body[p++] = sid.length;
  sid.copy(body, p);
  p += sid.length;
  body.writeUInt16BE(0x1301, p);
  p += 2;
  body[p++] = 0x00;
  body.writeUInt16BE(exts.length, p);
  p += 2;
  exts.copy(body, p);

  const hs = Buffer.alloc(4 + body.length);
  hs[0] = 0x02; // ServerHello
  hs[1] = (body.length >> 16) & 0xff;
  hs[2] = (body.length >> 8) & 0xff;
  hs[3] = body.length & 0xff;
  body.copy(hs, 4);

  const rec = Buffer.alloc(5 + hs.length);
  rec[0] = 0x16;
  rec.writeUInt16BE(0x0303, 1);
  rec.writeUInt16BE(hs.length, 3);
  hs.copy(rec, 5);
  return rec;
}

function verifyFips203KeyShare(share) {
  assert.equal(share.keyLen, 1216, "X25519MLKEM768 key_share must be 1216 bytes");
  // First 1152 bytes = 768 12-bit integers packed via FIPS 203 ByteEncode_12, each < 3329
  for (let i = 0; i < 384; i++) {
    const b0 = share.keyData[i * 3];
    const b1 = share.keyData[i * 3 + 1];
    const b2 = share.keyData[i * 3 + 2];
    const c0 = b0 | ((b1 & 0x0f) << 8);
    const c1 = (b1 >> 4) | (b2 << 4);
    assert.ok(c0 < 3329, `Coefficient ${i * 2} = ${c0} must be < 3329`);
    assert.ok(c1 < 3329, `Coefficient ${i * 2 + 1} = ${c1} must be < 3329`);
  }
}

test("M3: SSRF guard rejects http://, loopback, link-local, ULA/multicast/NAT64 IPv6, and IPv4-mapped IPv6", async () => {
  const { POST } = await loadWwwModule("apps/www/src/app/api/scan/route.ts");

  const blockedUrls = [
    "http://example.com",
    "https://user:pass@example.com",
    "https://127.0.0.1",
    "https://169.254.169.254/latest/meta-data/",
    "https://[::1]",
    "https://[::ffff:7f00:1]",
    "https://[64:ff9b::1]",
    "https://[ff02::1]",
  ];

  for (const url of blockedUrls) {
    const req = makeNextRequest("https://withnen.com/api/scan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
    });
    const res = await POST(req);
    assert.equal(res.status, 400, `Expected HTTP 400 SSRF block for ${url}`);
    const body = await res.json();
    assert.equal(body.ok, false);
  }
});

test("M3: tls-probe sends valid FIPS 203 0x11ec ClientHello and parses ServerHello + HelloRetryRequest", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nen-tls-test-"));
  const keyPath = path.join(tmpDir, "key.pem");
  const certPath = path.join(tmpDir, "cert.pem");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-keyout",
      keyPath,
      "-out",
      certPath,
      "-days",
      "1",
      "-nodes",
      "-subj",
      "/CN=probe-test.example",
    ],
    { stdio: "ignore" },
  );

  const httpsServer = https.createServer(
    {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath),
      minVersion: "TLSv1.3",
      maxVersion: "TLSv1.3",
    },
    (req, res) => {
      res.writeHead(200, {
        server: "nen-test-edge",
        "x-nen-protocol": "v3",
      });
      res.end();
    },
  );

  let mode = "server_hello";
  const capturedShares = [];

  const rawServer = net.createServer((socket) => {
    let chunks = Buffer.alloc(0);
    socket.on("data", (d) => {
      chunks = Buffer.concat([chunks, d]);
      if (chunks.length >= 5) {
        const recLen = chunks.readUInt16BE(3);
        if (chunks.length >= 5 + recLen) {
          const parsed = parseClientHelloKeyShares(chunks);
          capturedShares.push(parsed.shares);
          if (mode === "hrr") {
            const hrrRandom = Buffer.from(
              "CF21AD74E59A6111BE1D8C021E65B891C2A211167ABB8C5E079E09E2C8A8339C",
              "hex",
            );
            socket.end(
              buildServerHelloRecord({
                random: hrrRandom,
                sessionId: parsed.sessionId,
                group: 0x6399,
                isHelloRetryRequest: true,
              }),
            );
          } else {
            socket.end(
              buildServerHelloRecord({
                random: Buffer.alloc(32, 0x11),
                sessionId: parsed.sessionId,
                group: 0x11ec,
                isHelloRetryRequest: false,
              }),
            );
          }
        }
      }
    });
  });

  await new Promise((r) => httpsServer.listen(0, "127.0.0.1", r));
  await new Promise((r) => rawServer.listen(0, "127.0.0.1", r));

  const tlsPort = httpsServer.address().port;
  const rawPort = rawServer.address().port;
  const publicFakeIp = "93.184.216.34";

  const mockDnsPromises = {
    async lookup() {
      return [{ address: publicFakeIp, family: 4 }];
    },
  };

  class PatchedSocket extends net.Socket {
    connect(...args) {
      if (typeof args[0] === "object" && args[0] !== null) {
        const opts = { ...args[0] };
        if (opts.host === publicFakeIp) {
          opts.host = "127.0.0.1";
          opts.port = rawPort;
        }
        return super.connect(opts, args[1]);
      }
      if (typeof args[0] === "number" && args[1] === publicFakeIp) {
        return super.connect(rawPort, "127.0.0.1", args[2]);
      }
      return super.connect(...args);
    }
  }

  const mockNet = {
    ...net,
    Socket: PatchedSocket,
    connect(opts, ...rest) {
      if (typeof opts === "object" && opts !== null && opts.host === publicFakeIp) {
        return net.connect({ ...opts, host: "127.0.0.1", port: rawPort }, ...rest);
      }
      if (typeof opts === "number" && rest[0] === publicFakeIp) {
        return net.connect(rawPort, "127.0.0.1", ...rest.slice(1));
      }
      return net.connect(opts, ...rest);
    },
    createConnection(opts, ...rest) {
      return this.connect(opts, ...rest);
    },
  };

  const mockTls = {
    ...tls,
    connect(opts, ...rest) {
      const patched =
        typeof opts === "object" && opts !== null && opts.host === publicFakeIp
          ? { ...opts, host: "127.0.0.1" }
          : opts;
      return tls.connect(patched, ...rest);
    },
  };

  const mockHttps = {
    ...https,
    request(opts, ...rest) {
      const patched =
        typeof opts === "object" && opts !== null && opts.host === publicFakeIp
          ? { ...opts, host: "127.0.0.1" }
          : opts;
      return https.request(patched, ...rest);
    },
  };

  try {
    const tlsProbe = await loadWwwModule("apps/www/src/lib/tls-probe.ts", {
      mockModules: {
        "node:dns/promises": mockDnsPromises,
        "node:net": mockNet,
        "node:tls": mockTls,
        "node:https": mockHttps,
      },
    });
    const probeFn = tlsProbe.probeTlsTarget ?? tlsProbe.probeTls ?? tlsProbe.default;
    assert.equal(typeof probeFn, "function", "Expected probeTlsTarget export");

    // 1. ServerHello with 0x11ec (X25519MLKEM768)
    mode = "server_hello";
    const res1 = await probeFn(`https://probe-test.example:${tlsPort}/`);
    assert.equal(res1.pqProbe.hybridPqSupported, true);
    assert.match(
      String(res1.pqProbe.selectedGroupName || res1.pqProbe.selectedGroupHex || ""),
      /X25519MLKEM768|0x11ec/i,
    );
    assert.equal(res1.http.nenEndpointDetected, true);

    assert.equal(capturedShares.length, 1);
    const share11ec = capturedShares[0].find((s) => s.group === 0x11ec);
    assert.ok(share11ec, "ClientHello must offer key_share 0x11ec");
    verifyFips203KeyShare(share11ec);

    // 2. HelloRetryRequest with 0x6399 (X25519Kyber768Draft00)
    mode = "hrr";
    const res2 = await probeFn(`https://probe-test.example:${tlsPort}/`);
    assert.equal(res2.pqProbe.hybridPqSupported, true);
    assert.equal(res2.pqProbe.pqDraft, true);
    assert.match(
      String(res2.pqProbe.selectedGroupName || res2.pqProbe.selectedGroupHex || ""),
      /X25519Kyber768Draft00|0x6399/i,
    );
  } finally {
    await new Promise((r) => httpsServer.close(r));
    await new Promise((r) => rawServer.close(r));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("M3: exposure-analyzer handles JSON, block/flow YAML, $ref cycles, allOf/oneOf, logs, malformed YAML, and deterministic scoring", async () => {
  const analyzer = await loadWwwModule("apps/www/src/lib/exposure-analyzer.ts");
  const { POST } = await loadWwwModule("apps/www/src/app/api/scan/route.ts");

  const analyze =
    analyzer.analyzeExposure ?? analyzer.analyzeExposures ?? analyzer.default;
  assert.equal(typeof analyze, "function", "Expected analyzeExposure export");

  // 1. OpenAPI JSON with $ref cycle + allOf + oneOf + 4 sensitive categories
  const openApiJson = JSON.stringify({
    openapi: "3.0.3",
    paths: {
      "/v1/checkout": {
        post: {
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  allOf: [
                    { $ref: "#/components/schemas/AuthInput" },
                    { $ref: "#/components/schemas/PaymentInput" },
                    { $ref: "#/components/schemas/CycleNode" },
                  ],
                },
              },
            },
          },
          responses: {
            "200": {
              description: "ok",
              content: {
                "application/json": {
                  schema: {
                    oneOf: [
                      { $ref: "#/components/schemas/AiPrompt" },
                      { $ref: "#/components/schemas/PatientProfile" },
                    ],
                  },
                },
              },
            },
          },
        },
      },
    },
    components: {
      schemas: {
        AuthInput: {
          type: "object",
          properties: { apiKey: { type: "string" } },
        },
        PaymentInput: {
          type: "object",
          properties: { cardNumber: { type: "string" } },
        },
        AiPrompt: {
          type: "object",
          properties: { prompt: { type: "string" } },
        },
        PatientProfile: {
          type: "object",
          properties: { ssn: { type: "string" }, email: { type: "string" } },
        },
        CycleNode: {
          type: "object",
          properties: {
            next: { $ref: "#/components/schemas/CycleNode" },
          },
        },
      },
    },
  });

  const blockYaml = [
    "openapi: 3.0.3",
    "paths:",
    "  /v1/login:",
    "    post:",
    "      requestBody:",
    "        content:",
    "          application/json:",
    "            schema:",
    "              $ref: '#/components/schemas/Creds'",
    "components:",
    "  schemas:",
    "    Creds:",
    "      type: object",
    "      properties:",
    "        password:",
    "          type: string",
    "        email:",
    "          type: string",
  ].join("\n");

  const flowYaml = `openapi: 3.0.3
paths: { /v1/pay: { post: { requestBody: { content: { application/json: { schema: { type: object, properties: { cardNumber: { type: string }, prompt: { type: string } } } } } } } } }`;

  const logText = [
    '2026-12-06T12:00:00Z POST /v1/login email=alice@acme.io authorization="Bearer supersecret_token_999"',
    '2026-12-06T12:00:01Z POST /v1/ai prompt="diagnose patient ssn=123-45-6789"',
  ].join("\n");

  const rJsonA = analyze({ specText: openApiJson, logText });
  const rJsonB = analyze({ specText: openApiJson, logText });
  assert.equal(rJsonA.readinessScore, rJsonB.readinessScore, "Score must be deterministic");
  assert.ok(rJsonA.readinessScore >= 0 && rJsonA.readinessScore <= 100);
  assert.ok(Array.isArray(rJsonA.exposures) && rJsonA.exposures.length > 0);
  const serialized = JSON.stringify(rJsonA);
  assert.equal(serialized.includes("supersecret_token_999"), false, "Log secret must be redacted");
  assert.equal(serialized.includes("123-45-6789"), false, "SSN in logs must be redacted");

  const rBlock = analyze({ specText: blockYaml });
  assert.ok(rBlock.exposures.length > 0, "Block YAML should detect exposures");

  const rFlow = analyze({ specText: flowYaml });
  assert.ok(rFlow.exposures.length > 0, "Flow YAML should detect exposures");

  // Malformed YAML via /api/scan -> 400
  const badReq = makeNextRequest("https://withnen.com/api/scan", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ specText: "openapi: [\n  unclosed: { broken" }),
  });
  const badRes = await POST(badReq);
  assert.equal(badRes.status, 400);
  const badBody = await badRes.json();
  assert.equal(badBody.ok, false);
});

test("M3: report-generator emits valid CycloneDX 1.5 CBOM JSON and valid %PDF-1.4 with escaped literals", async () => {
  const { buildCbomJson, buildPdfReport } = await loadWwwModule(
    "apps/www/src/lib/report-generator.ts",
  );

  const sampleScan = {
    targetUrl: "https://api.acme.io (prod\\edge)",
    scannedAt: "2026-12-06T12:00:00.000Z",
    readinessScore: 42,
    scoreBreakdown: [
      { code: "NO_PQ_KEX", label: "TLS 1.3 lacks hybrid PQ key exchange", delta: -25 },
      { code: "NO_NEN_ENDPOINT", label: "No application-layer Nen endpoint", delta: -20 },
      { code: "EXPOSED_CATEGORIES", label: "1 sensitive category exposed", delta: -8 },
      { code: "EXPOSED_FINDINGS", label: "1 exposed finding", delta: -5 },
    ],
    tlsProbe: {
      targetUrl: "https://api.acme.io",
      hostname: "api.acme.io",
      port: 443,
      resolvedIp: "93.184.216.34",
      probedAt: "2026-12-06T12:00:00.000Z",
      tls: {
        protocol: "TLSv1.3",
        cipherName: "TLS_AES_256_GCM_SHA384",
        cipherVersion: "TLSv1.3",
        authorized: true,
        authorizationError: null,
        certificate: null,
      },
      pqProbe: {
        recordType: "ServerHello",
        negotiatedVersion: "TLSv1.3",
        cipherSuite: "TLS_AES_256_GCM_SHA384",
        selectedGroupHex: "0x001d",
        selectedGroupName: "X25519",
        hybridPqSupported: false,
        pqDraft: false,
        keyShareLength: 32,
      },
      http: {
        reachable: true,
        statusCode: 200,
        server: "nginx",
        cfRay: null,
        via: null,
        nenHeaders: {},
        nenEndpointDetected: false,
        error: null,
      },
    },
    exposures: [
      {
        id: "exp-1",
        category: "auth",
        source: "openapi",
        location: "POST /v1/login (token\\secret)",
        field: "apiKey",
        sample: "ab***",
        severity: "critical",
        recommendation: "Encrypt payload with Nen.",
      },
    ],
    summary: {
      totalExposures: 1,
      exposedCategories: ["auth"],
      exposedOpenApiRoutes: 1,
      exposedLogFindings: 0,
      openapiOperationsChecked: 1,
      logLinesChecked: 0,
    },
  };

  const cbom = buildCbomJson(sampleScan);
  assert.equal(cbom.bomFormat, "CycloneDX");
  assert.equal(cbom.specVersion, "1.5");
  assert.ok(typeof cbom.serialNumber === "string" && cbom.serialNumber.startsWith("urn:uuid:"));
  assert.ok(cbom.metadata && typeof cbom.metadata === "object");
  assert.ok(Array.isArray(cbom.components) && cbom.components.length > 0);
  assert.ok(Array.isArray(cbom.properties));

  const pdfBytes = Buffer.from(buildPdfReport(sampleScan));
  const pdfStr = pdfBytes.toString("latin1");
  assert.ok(pdfStr.startsWith("%PDF-1.4"), "PDF must start with %PDF-1.4");
  assert.ok(pdfStr.trimEnd().endsWith("%%EOF"), "PDF must end with %%EOF");

  // Verify ASCII-only printable characters outside binary stream or escaped literals
  assert.ok(pdfStr.includes("\\(") && pdfStr.includes("\\)") && pdfStr.includes("\\\\"),
    "PDF must escape (, ), and \\ inside text literals");

  // Verify xref table byte offsets point to matching object definitions
  const xrefMatch = pdfStr.match(/xref\r?\n0 (\d+)\r?\n([\s\S]*?)\r?\ntrailer/);
  assert.ok(xrefMatch, "PDF must contain xref table");
  const objCount = Number(xrefMatch[1]);
  const entries = xrefMatch[2].trim().split(/\r?\n/);
  assert.equal(entries.length, objCount);
  for (let i = 1; i < entries.length; i++) {
    const offset = Number(entries[i].slice(0, 10));
    const slice = pdfBytes.subarray(offset, offset + 16).toString("latin1");
    assert.ok(
      slice.startsWith(`${i} 0 obj`),
      `xref entry ${i} offset ${offset} expected "${i} 0 obj", got "${slice}"`,
    );
  }
});

test("M3: POST /api/scan/report validates input bounds, work email, and returns 503 without lead sinks", async () => {
  const { POST } = await loadWwwModule("apps/www/src/app/api/scan/report/route.ts");

  await withEnv(UNSET_LEAD_ENV, async () => {
    // 1. Reject free email -> 400
    const freeReq = makeNextRequest("https://withnen.com/api/scan/report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        workEmail: "dev@gmail.com",
        company: "Acme",
        scanResult: { readinessScore: 55, exposures: [] },
      }),
    });
    const freeRes = await POST(freeReq);
    assert.equal(freeRes.status, 400);

    // 2. Reject invalid scanResult (score out of bounds / >200 exposures) -> 400
    const badScoreReq = makeNextRequest("https://withnen.com/api/scan/report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        workEmail: "sec@acme.io",
        scanResult: { readinessScore: 150, exposures: [] },
      }),
    });
    assert.equal((await POST(badScoreReq)).status, 400);

    const tooManyExposuresReq = makeNextRequest("https://withnen.com/api/scan/report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        workEmail: "sec@acme.io",
        scanResult: {
          readinessScore: 50,
          exposures: Array.from({ length: 201 }, (_, i) => ({ field: `f${i}` })),
        },
      }),
    });
    assert.equal((await POST(tooManyExposuresReq)).status, 400);

    // 3. Reject oversized body > 512 KB -> 400 or 413
    const hugeBody = JSON.stringify({
      workEmail: "sec@acme.io",
      scanResult: { readinessScore: 50, exposures: [], pad: "x".repeat(530 * 1024) },
    });
    const hugeReq = makeNextRequest("https://withnen.com/api/scan/report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: hugeBody,
    });
    const hugeRes = await POST(hugeReq);
    assert.ok(
      hugeRes.status === 400 || hugeRes.status === 413,
      `Expected 400 or 413 for >512 KB body, got ${hugeRes.status}`,
    );

    // 4. Valid request without lead sinks -> 503
    const okShapeReq = makeNextRequest("https://withnen.com/api/scan/report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        workEmail: "sec@acme.io",
        company: "Acme",
        scanResult: {
          target: "https://api.acme.io",
          readinessScore: 60,
          exposures: [],
        },
      }),
    });
    const unconfRes = await POST(okShapeReq);
    assert.equal(unconfRes.status, 503);
    const unconfBody = await unconfRes.json();
    assert.equal(unconfBody.ok, false);
    assert.equal(unconfBody.configured, false);
    assert.equal(unconfBody.delivered, false);
  });
});

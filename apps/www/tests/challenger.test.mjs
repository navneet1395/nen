import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import tls from "node:tls";
import {
  REPO_ROOT,
  getWorkspaceRequire,
  loadWwwModule,
  makeNextRequest,
  withEnv,
} from "./helpers.mjs";

const SCAN_SCRIPT = path.join(REPO_ROOT, ".github/actions/withnen-scan/scan.mjs");
const EXPORT_EVIDENCE_SCRIPT = path.join(
  REPO_ROOT,
  "integrations/vanta-drata/export-evidence.mjs",
);

const UNSET_ALL_ENV = {
  STRIPE_SECRET_KEY: undefined,
  STRIPE_PRICE_CLOUD_MONTHLY: undefined,
  STRIPE_PRICE_TEAM_MONTHLY: undefined,
  STRIPE_WEBHOOK_SECRET: undefined,
  NEN_LICENSE_SIGNING_KEY: undefined,
  NEN_LICENSE_AUTHORITY_PUBLIC_KEY: undefined,
  META_PIXEL_ID: undefined,
  NEXT_PUBLIC_META_PIXEL_ID: undefined,
  META_CAPI_ACCESS_TOKEN: undefined,
  META_TEST_EVENT_CODE: undefined,
  LEADS_WEBHOOK_URL: undefined,
  LEADS_WEBHOOK_TOKEN: undefined,
  RESEND_API_KEY: undefined,
  LEADS_TO_EMAIL: undefined,
  LEADS_FROM_EMAIL: undefined,
  REDIS_URL: undefined,
};

function parseClientHello(buf) {
  assert.ok(buf.length >= 9, "ClientHello TLS record too short");
  assert.equal(buf[0], 0x16, "Expected Handshake record 0x16");
  const recLen = buf.readUInt16BE(3);
  assert.equal(buf.length, 5 + recLen, "Expected single ClientHello record");
  const hs = buf.subarray(5, 5 + recLen);
  assert.equal(hs[0], 0x01, "Expected ClientHello handshake type 0x01");
  const hsLen = hs.readUIntBE(1, 3);
  const body = hs.subarray(4, 4 + hsLen);

  let off = 2 + 32;
  const sidLen = body[off++];
  const sessionId = body.subarray(off, off + sidLen);
  off += sidLen;
  const csLen = body.readUInt16BE(off);
  off += 2 + csLen;
  const cmLen = body[off++];
  off += cmLen;
  const extTotalLen = body.readUInt16BE(off);
  off += 2;
  const extEnd = off + extTotalLen;

  const extensions = new Map();
  while (off + 4 <= extEnd) {
    const type = body.readUInt16BE(off);
    const len = body.readUInt16BE(off + 2);
    off += 4;
    extensions.set(type, body.subarray(off, off + len));
    off += len;
  }

  const shares = [];
  const ksExt = extensions.get(0x0033);
  if (ksExt) {
    const listLen = ksExt.readUInt16BE(0);
    let p = 2;
    while (p + 4 <= 2 + listLen) {
      const group = ksExt.readUInt16BE(p);
      const keyLen = ksExt.readUInt16BE(p + 2);
      p += 4;
      shares.push({ group, keyLen, keyData: ksExt.subarray(p, p + keyLen) });
      p += keyLen;
    }
  }

  return { sessionId, extensions, shares };
}

function buildServerHelloRecord({
  random,
  sessionId = Buffer.alloc(0),
  group,
  isHelloRetryRequest = false,
  includeSupportedVersions = true,
  legacyVersion = 0x0303,
}) {
  const exts = [];
  if (includeSupportedVersions) {
    exts.push(Buffer.from([0x00, 0x2b, 0x00, 0x02, 0x03, 0x04]));
  }
  if (group !== null && group !== undefined) {
    if (isHelloRetryRequest) {
      const ks = Buffer.alloc(6);
      ks.writeUInt16BE(0x0033, 0);
      ks.writeUInt16BE(2, 2);
      ks.writeUInt16BE(group, 4);
      exts.push(ks);
    } else {
      const pub = Buffer.alloc(32, 0x5a);
      const ks = Buffer.alloc(8 + pub.length);
      ks.writeUInt16BE(0x0033, 0);
      ks.writeUInt16BE(4 + pub.length, 2);
      ks.writeUInt16BE(group, 4);
      ks.writeUInt16BE(pub.length, 6);
      pub.copy(ks, 8);
      exts.push(ks);
    }
  }

  const extBuf = Buffer.concat(exts);
  const body = Buffer.alloc(
    2 + 32 + 1 + sessionId.length + 2 + 1 + (exts.length > 0 ? 2 + extBuf.length : 0),
  );
  let p = 0;
  body.writeUInt16BE(legacyVersion, p);
  p += 2;
  random.copy(body, p);
  p += 32;
  body[p++] = sessionId.length;
  sessionId.copy(body, p);
  p += sessionId.length;
  body.writeUInt16BE(includeSupportedVersions ? 0x1301 : 0xc02f, p);
  p += 2;
  body[p++] = 0x00;
  if (exts.length > 0) {
    body.writeUInt16BE(extBuf.length, p);
    p += 2;
    extBuf.copy(body, p);
  }

  const hs = Buffer.alloc(4 + body.length);
  hs[0] = 0x02;
  hs.writeUIntBE(body.length, 1, 3);
  body.copy(hs, 4);

  const rec = Buffer.alloc(5 + hs.length);
  rec[0] = 0x16;
  rec.writeUInt16BE(0x0303, 1);
  rec.writeUInt16BE(hs.length, 3);
  hs.copy(rec, 5);
  return rec;
}

function assertValidFips203Share(share) {
  assert.equal(share.keyLen, 1216, "X25519MLKEM768 share must be 1216 bytes");
  for (let i = 0; i < 384; i++) {
    const b0 = share.keyData[i * 3];
    const b1 = share.keyData[i * 3 + 1];
    const b2 = share.keyData[i * 3 + 2];
    const c0 = b0 | ((b1 & 0x0f) << 8);
    const c1 = (b1 >> 4) | (b2 << 4);
    assert.ok(c0 < 3329, `Coefficient ${i * 2} = ${c0} exceeds q-1 (3328)`);
    assert.ok(c1 < 3329, `Coefficient ${i * 2 + 1} = ${c1} exceeds q-1 (3328)`);
  }
  const x25519Part = share.keyData.subarray(1184, 1216);
  assert.equal(x25519Part.length, 32);
  assert.ok(x25519Part.some((b) => b !== 0), "X25519 share must be non-zero");
}

// ---------------------------------------------------------------------------
// 1. SSRF defenses in tls-probe.ts and scan.mjs
// ---------------------------------------------------------------------------

test("Challenger P1a: tls-probe.ts SSRF guard blocks protocols, userinfo, IPv4-mapped hex/dotted, CGNAT, NAT64, multicast, and invalid ports", async () => {
  const tlsProbe = await loadWwwModule("apps/www/src/lib/tls-probe.ts");
  const { POST } = await loadWwwModule("apps/www/src/app/api/scan/route.ts");

  // Direct IP classifier checks (including dotted & hex IPv4-mapped IPv6, CGNAT, NAT64, multicast)
  const blockedIps = [
    "0.0.0.0",
    "10.0.0.1",
    "100.64.0.1",
    "100.127.255.254",
    "127.0.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "192.0.0.1",
    "192.168.1.1",
    "224.0.0.1",
    "240.0.0.1",
    "::",
    "::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:100.64.0.1",
    "::ffff:6440:1",
    "::ffff:a9fe:a9fe",
    "64:ff9b::1",
    "64:ff9b::7f00:1",
    "ff02::1",
    "ff05::2",
    "fc00::1",
    "fd12:3456:789a::1",
    "fe80::1",
    "fe80::1%eth0",
  ];
  for (const ip of blockedIps) {
    assert.equal(tlsProbe.isBlockedIp(ip), true, `isBlockedIp must block ${ip}`);
  }
  assert.equal(tlsProbe.isBlockedIp("100.128.0.1"), false, "100.128.0.1 is outside CGNAT");
  assert.equal(tlsProbe.isBlockedIp("93.184.216.34"), false, "Public IPv4 should be allowed");

  const blockedUrls = [
    "http://example.com",
    "ftp://example.com/resource",
    "https://user:pass@example.com",
    "https://user@example.com",
    "https://:pass@example.com",
    "https://100.64.0.1/api",
    "https://127.0.0.1",
    "https://0x7f000001",
    "https://2130706433",
    "https://[::ffff:127.0.0.1]",
    "https://[::ffff:7f00:1]",
    "https://[::ffff:6440:1]",
    "https://[::ffff:100.64.0.1]",
    "https://[64:ff9b::1]",
    "https://[ff02::1]",
    "https://example.com:0",
    "https://example.com:65536",
    "https://example.com:99999",
    "https://example.com:abc",
    "https://localhost/health",
    "https://api.internal/secret",
  ];

  for (const url of blockedUrls) {
    await assert.rejects(
      () => tlsProbe.validateAndResolveTarget(url),
      (err) => err instanceof tlsProbe.TlsProbeError && err.status === 400,
      `tls-probe must reject ${url} with 400 TlsProbeError`,
    );

    const req = makeNextRequest("https://withnen.com/api/scan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
    });
    const res = await POST(req);
    assert.equal(res.status, 400, `/api/scan must return 400 for ${url}`);
    const body = await res.json();
    assert.equal(body.ok, false);
  }

  // DNS rebinding / private DNS resolution checks
  for (const resolved of ["100.64.0.1", "::ffff:7f00:1", "::ffff:127.0.0.1", "64:ff9b::1", "ff02::1"]) {
    const mockedProbe = await loadWwwModule("apps/www/src/lib/tls-probe.ts", {
      mockModules: {
        "node:dns/promises": {
          async lookup() {
            return [{ address: resolved, family: resolved.includes(":") ? 6 : 4 }];
          },
        },
      },
    });
    await assert.rejects(
      () => mockedProbe.validateAndResolveTarget("https://rebind-test.example"),
      (err) => err instanceof mockedProbe.TlsProbeError && err.code === "SSRF_BLOCKED",
      `DNS resolving to ${resolved} must raise SSRF_BLOCKED`,
    );
  }
});

test("Challenger P1b: scan.mjs SSRF guard blocks protocols, userinfo, IPv4-mapped hex/dotted, CGNAT, NAT64, multicast, and invalid ports", async () => {
  const scanMod = await import(SCAN_SCRIPT);

  for (const ip of [
    "100.64.0.1",
    "127.0.0.1",
    "169.254.169.254",
    "::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:6440:1",
    "::ffff:100.64.0.1",
    "64:ff9b::1",
    "ff02::1",
    "fe80::1",
    "fc00::1",
  ]) {
    assert.equal(scanMod.isBlockedIp(ip), true, `scan.mjs isBlockedIp must block ${ip}`);
  }

  const badUrls = [
    "http://example.com",
    "https://user:pass@example.com",
    "https://user@example.com",
    "https://100.64.0.1",
    "https://[::ffff:127.0.0.1]",
    "https://[::ffff:7f00:1]",
    "https://[::ffff:6440:1]",
    "https://[64:ff9b::1]",
    "https://[ff02::1]",
    "https://example.com:0",
    "https://example.com:65536",
    "https://example.com:badport",
  ];

  for (const url of badUrls) {
    await assert.rejects(
      () => scanMod.validateAndResolveTarget(url),
      /Invalid|https:|credentials|port|Blocked/i,
      `scan.mjs validateAndResolveTarget must reject ${url}`,
    );
  }
});

test("Challenger P1c: tls-probe.ts handles public IP literal targets without ERR_INVALID_ARG_VALUE", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nen-ip-probe-"));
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
      "/CN=93.184.216.34",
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
      res.writeHead(200, { server: "ip-literal-test" });
      res.end();
    },
  );
  const rawServer = net.createServer((socket) => {
    let chunks = Buffer.alloc(0);
    socket.on("data", (d) => {
      chunks = Buffer.concat([chunks, d]);
      if (chunks.length >= 5) {
        const recLen = chunks.readUInt16BE(3);
        if (chunks.length >= 5 + recLen) {
          const parsed = parseClientHello(chunks);
          assert.equal(
            parsed.extensions.has(0x0000),
            false,
            "RFC 6066 forbids SNI for IP literals",
          );
          socket.end(
            buildServerHelloRecord({
              random: Buffer.alloc(32, 0x22),
              sessionId: parsed.sessionId,
              group: 0x11ec,
            }),
          );
        }
      }
    });
  });

  await new Promise((r) => httpsServer.listen(0, "127.0.0.1", r));
  await new Promise((r) => rawServer.listen(0, "127.0.0.1", r));
  const tlsPort = httpsServer.address().port;
  const rawPort = rawServer.address().port;
  const publicIp = "93.184.216.34";

  const mockNet = {
    ...net,
    createConnection(opts, ...rest) {
      const patched =
        opts && typeof opts === "object" && opts.host === publicIp
          ? { ...opts, host: "127.0.0.1", port: rawPort }
          : opts;
      return net.createConnection(patched, ...rest);
    },
  };
  const mockTls = {
    ...tls,
    connect(opts, ...rest) {
      const patched =
        opts && typeof opts === "object" && opts.host === publicIp
          ? { ...opts, host: "127.0.0.1" }
          : opts;
      return tls.connect(patched, ...rest);
    },
  };
  const mockHttps = {
    ...https,
    request(opts, ...rest) {
      const patched =
        opts && typeof opts === "object" && opts.host === publicIp
          ? { ...opts, host: "127.0.0.1" }
          : opts;
      return https.request(patched, ...rest);
    },
  };

  try {
    const tlsProbe = await loadWwwModule("apps/www/src/lib/tls-probe.ts", {
      mockModules: {
        "node:net": mockNet,
        "node:tls": mockTls,
        "node:https": mockHttps,
      },
    });
    const res = await tlsProbe.probeTlsTarget(`https://${publicIp}:${tlsPort}/`);
    assert.equal(res.pqProbe.hybridPqSupported, true);
    assert.equal(res.pqProbe.selectedGroupName, "X25519MLKEM768");
  } finally {
    await new Promise((r) => httpsServer.close(r));
    await new Promise((r) => rawServer.close(r));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// 2. TLS 1.3 X25519MLKEM768 ClientHello & ServerHello/HRR parsing
// ---------------------------------------------------------------------------

test("Challenger P2a: tls-probe.ts & scan.mjs encode FIPS 203 0x11ec ClientHello and parse ServerHello, HRR, TLS 1.2, and Alert", async () => {
  const tlsProbe = await loadWwwModule("apps/www/src/lib/tls-probe.ts");
  const scanMod = await import(SCAN_SCRIPT);

  // Verify ClientHello wire format for DNS hostname vs IP literal
  for (const ch of [
    tlsProbe.buildTls13ClientHello("api.acme.io"),
    scanMod.buildTls13PqClientHello("api.acme.io"),
  ]) {
    const parsed = parseClientHello(ch);
    assert.ok(parsed.extensions.has(0x0000), "DNS hostname must include SNI");
    assert.deepEqual(parsed.extensions.get(0x002b), Buffer.from([0x02, 0x03, 0x04]));
    const share11ec = parsed.shares.find((s) => s.group === 0x11ec);
    const share001d = parsed.shares.find((s) => s.group === 0x001d);
    assert.ok(share11ec, "Must offer X25519MLKEM768 (0x11ec)");
    assertValidFips203Share(share11ec);
    assert.ok(share001d && share001d.keyLen === 32, "Must offer X25519 fallback (0x001d)");
  }

  for (const chIp of [
    tlsProbe.buildTls13ClientHello("1.1.1.1"),
    scanMod.buildTls13PqClientHello("1.1.1.1"),
  ]) {
    const parsedIp = parseClientHello(chIp);
    assert.equal(parsedIp.extensions.has(0x0000), false, "IP literal must omit SNI");
  }

  // Mock TLS socket tests for ServerHello (0x11ec, 0x001d, TLS 1.2), HRR (0x6399, 0x11ec), and Alert (0x15)
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nen-tls-chal-"));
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
      "/CN=probe-chal.example",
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
      res.writeHead(200, { server: "chal-edge", "x-nen-protocol": "v3" });
      res.end();
    },
  );

  const hrrRandom = Buffer.from(
    "CF21AD74E59A6111BE1D8C021E65B891C2A211167ABB8C5E079E09E2C8A8339C",
    "hex",
  );
  let mode = "pq_11ec_chunked";

  const rawServer = net.createServer((socket) => {
    let chunks = Buffer.alloc(0);
    socket.on("data", (d) => {
      chunks = Buffer.concat([chunks, d]);
      if (chunks.length >= 5) {
        const recLen = chunks.readUInt16BE(3);
        if (chunks.length >= 5 + recLen) {
          const parsed = parseClientHello(chunks);
          let reply;
          if (mode === "pq_11ec_chunked") {
            reply = buildServerHelloRecord({
              random: Buffer.alloc(32, 0x11),
              sessionId: parsed.sessionId,
              group: 0x11ec,
            });
            // Send split across two TCP chunks to verify record reassembly
            socket.write(reply.subarray(0, 3));
            setTimeout(() => socket.end(reply.subarray(3)), 10);
            return;
          } else if (mode === "hrr_6399") {
            reply = buildServerHelloRecord({
              random: hrrRandom,
              sessionId: parsed.sessionId,
              group: 0x6399,
              isHelloRetryRequest: true,
            });
          } else if (mode === "hrr_11ec") {
            reply = buildServerHelloRecord({
              random: hrrRandom,
              sessionId: parsed.sessionId,
              group: 0x11ec,
              isHelloRetryRequest: true,
            });
          } else if (mode === "classical_x25519") {
            reply = buildServerHelloRecord({
              random: Buffer.alloc(32, 0x33),
              sessionId: parsed.sessionId,
              group: 0x001d,
            });
          } else if (mode === "tls12") {
            reply = buildServerHelloRecord({
              random: Buffer.alloc(32, 0x44),
              sessionId: parsed.sessionId,
              group: null,
              includeSupportedVersions: false,
              legacyVersion: 0x0303,
            });
          } else if (mode === "alert") {
            reply = Buffer.from([0x15, 0x03, 0x03, 0x00, 0x02, 0x02, 40]); // fatal handshake_failure
          }
          socket.end(reply);
        }
      }
    });
  });

  await new Promise((r) => httpsServer.listen(0, "127.0.0.1", r));
  await new Promise((r) => rawServer.listen(0, "127.0.0.1", r));
  const tlsPort = httpsServer.address().port;
  const rawPort = rawServer.address().port;
  const fakePublicIp = "93.184.216.34";

  const mockDns = {
    async lookup() {
      return [{ address: fakePublicIp, family: 4 }];
    },
  };
  const mockNet = {
    ...net,
    createConnection(opts, ...rest) {
      const patched =
        opts && typeof opts === "object" && opts.host === fakePublicIp
          ? { ...opts, host: "127.0.0.1", port: rawPort }
          : opts;
      return net.createConnection(patched, ...rest);
    },
  };
  const mockTls = {
    ...tls,
    connect(opts, ...rest) {
      const patched =
        opts && typeof opts === "object" && opts.host === fakePublicIp
          ? { ...opts, host: "127.0.0.1" }
          : opts;
      return tls.connect(patched, ...rest);
    },
  };
  const mockHttps = {
    ...https,
    request(opts, ...rest) {
      const patched =
        opts && typeof opts === "object" && opts.host === fakePublicIp
          ? { ...opts, host: "127.0.0.1" }
          : opts;
      return https.request(patched, ...rest);
    },
  };

  try {
    const wiredProbe = await loadWwwModule("apps/www/src/lib/tls-probe.ts", {
      mockModules: {
        "node:dns/promises": mockDns,
        "node:net": mockNet,
        "node:tls": mockTls,
        "node:https": mockHttps,
      },
    });

    mode = "pq_11ec_chunked";
    const r1 = await wiredProbe.probeTlsTarget(`https://probe-chal.example:${tlsPort}/`);
    assert.equal(r1.pqProbe.recordType, "ServerHello");
    assert.equal(r1.pqProbe.selectedGroupHex, "0x11ec");
    assert.equal(r1.pqProbe.selectedGroupName, "X25519MLKEM768");
    assert.equal(r1.pqProbe.hybridPqSupported, true);
    assert.equal(r1.pqProbe.pqDraft, false);
    assert.equal(r1.http.nenEndpointDetected, true);

    mode = "hrr_6399";
    const r2 = await wiredProbe.probeTlsTarget(`https://probe-chal.example:${tlsPort}/`);
    assert.equal(r2.pqProbe.recordType, "HelloRetryRequest");
    assert.equal(r2.pqProbe.selectedGroupHex, "0x6399");
    assert.equal(r2.pqProbe.hybridPqSupported, true);
    assert.equal(r2.pqProbe.pqDraft, true);

    mode = "hrr_11ec";
    const r3 = await wiredProbe.probeTlsTarget(`https://probe-chal.example:${tlsPort}/`);
    assert.equal(r3.pqProbe.recordType, "HelloRetryRequest");
    assert.equal(r3.pqProbe.selectedGroupHex, "0x11ec");
    assert.equal(r3.pqProbe.hybridPqSupported, true);
    assert.equal(r3.pqProbe.pqDraft, false);

    mode = "classical_x25519";
    const r4 = await wiredProbe.probeTlsTarget(`https://probe-chal.example:${tlsPort}/`);
    assert.equal(r4.pqProbe.recordType, "ServerHello");
    assert.equal(r4.pqProbe.selectedGroupHex, "0x001d");
    assert.equal(r4.pqProbe.hybridPqSupported, false);

    mode = "tls12";
    const r5 = await wiredProbe.probeTlsTarget(`https://probe-chal.example:${tlsPort}/`);
    assert.equal(r5.pqProbe.negotiatedVersion, "TLSv1.2");
    assert.equal(r5.pqProbe.hybridPqSupported, false);

    mode = "alert";
    const r6 = await wiredProbe.probeTlsTarget(`https://probe-chal.example:${tlsPort}/`);
    assert.equal(r6.pqProbe.recordType, "Alert");
    assert.equal(r6.pqProbe.alertDescription, "handshake_failure");
    assert.equal(r6.pqProbe.hybridPqSupported, false);

    // Direct parseServerHelloRecord parity in scan.mjs
    const sh11ec = buildServerHelloRecord({
      random: Buffer.alloc(32, 0x11),
      group: 0x11ec,
    });
    const scanSh = scanMod.parseServerHelloRecord(sh11ec.subarray(5));
    assert.equal(scanSh.tls13, true);
    assert.equal(scanSh.hybridPqSupported, true);
    assert.equal(scanSh.selectedGroupId, "0x11ec");

    const hrr11ec = buildServerHelloRecord({
      random: hrrRandom,
      group: 0x11ec,
      isHelloRetryRequest: true,
    });
    const scanHrr = scanMod.parseServerHelloRecord(hrr11ec.subarray(5));
    assert.equal(scanHrr.isHelloRetryRequest, true);
    assert.equal(scanHrr.hybridPqSupported, true);
    assert.equal(scanHrr.selectedGroupId, "0x11ec");
  } finally {
    await new Promise((r) => httpsServer.close(r));
    await new Promise((r) => rawServer.close(r));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Challenger P2b: live public TLS target probe (cloudflare.com) when network is reachable", async (t) => {
  const tlsProbe = await loadWwwModule("apps/www/src/lib/tls-probe.ts");
  try {
    const res = await tlsProbe.probeTlsTarget("https://cloudflare.com");
    assert.equal(res.tls.protocol, "TLSv1.3");
    assert.equal(res.pqProbe.negotiatedVersion, "TLSv1.3");
    assert.equal(typeof res.pqProbe.hybridPqSupported, "boolean");
    assert.ok(
      res.pqProbe.recordType === "ServerHello" || res.pqProbe.recordType === "HelloRetryRequest",
    );
  } catch (err) {
    if (err?.code === "DNS_FAILED" || err?.code === "UNREACHABLE") {
      t.skip(`Network unavailable for live probe: ${err.message}`);
      return;
    }
    throw err;
  }
});

// ---------------------------------------------------------------------------
// 3. exposure-analyzer.ts boundary, cycles, combinators, size, redaction
// ---------------------------------------------------------------------------

test("Challenger P3: exposure-analyzer.ts rejects malformed YAML, survives deep $ref cycles, handles allOf/oneOf, enforces 256 KB limit, and redacts secrets", async () => {
  const analyzer = await loadWwwModule("apps/www/src/lib/exposure-analyzer.ts");
  const { POST } = await loadWwwModule("apps/www/src/app/api/scan/route.ts");

  const badYamlSamples = [
    'openapi: "3.0.3', // unclosed double quote
    "openapi: '3.0.3", // unclosed single quote
    "\topenapi: 3.0.3", // leading tab
    "openapi: 3.0.3\n  \tpaths: {}", // space + tab indentation
    "openapi: [\n  unclosed", // unclosed flow seq
    "openapi: { a: 1 ]", // mismatched bracket
    "openapi: 3.0.3\njust_a_key_without_colon", // missing colon
    "openapi: 3.0.3\npaths:\n    bad: 1\n  back: 2", // unexpected indent
    "   \n# comment only\n", // empty yaml
    "- item1\n- item2", // array root instead of object
    "title: not-openapi", // missing openapi/swagger/paths
  ];

  for (const bad of badYamlSamples) {
    assert.throws(
      () => analyzer.analyzeExposures({ specText: bad }),
      (err) => err instanceof analyzer.ExposureParseError && err.status === 400,
      `Expected ExposureParseError 400 for malformed YAML: ${JSON.stringify(bad)}`,
    );
  }

  // Deep $ref cycle (direct self-cycle, mutual cycle, and 40-hop chain > depth 32 guard)
  const schemas = {
    SelfCycle: {
      type: "object",
      properties: {
        token: { type: "string" },
        self: { $ref: "#/components/schemas/SelfCycle" },
      },
    },
    CycleA: { type: "object", properties: { b: { $ref: "#/components/schemas/CycleB" } } },
    CycleB: { type: "object", properties: { a: { $ref: "#/components/schemas/CycleA" }, ssn: { type: "string" } } },
  };
  for (let i = 0; i < 40; i++) {
    schemas[`Chain${i}`] =
      i < 39
        ? { type: "object", properties: { next: { $ref: `#/components/schemas/Chain${i + 1}` } } }
        : { type: "object", properties: { cardNumber: { type: "string" } } };
  }
  const deepSpec = JSON.stringify({
    openapi: "3.0.3",
    paths: {
      "/deep": {
        post: {
          parameters: [{ $ref: "#/components/parameters/CyclicParam" }],
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  allOf: [
                    { $ref: "#/components/schemas/SelfCycle" },
                    { $ref: "#/components/schemas/CycleA" },
                    {
                      oneOf: [
                        { $ref: "#/components/schemas/Chain0" },
                        { type: "object", properties: { prompt: { type: "string" } } },
                      ],
                    },
                  ],
                },
              },
            },
          },
        },
      },
    },
    components: {
      parameters: {
        CyclicParam: { $ref: "#/components/parameters/CyclicParam" },
      },
      schemas,
    },
  });

  const deepRes = analyzer.analyzeExposures({ specText: deepSpec });
  assert.ok(deepRes.exposures.some((e) => e.field.includes("token") && e.category === "auth"));
  assert.ok(deepRes.exposures.some((e) => e.field.includes("ssn") && e.category === "pii_phi"));
  assert.ok(deepRes.exposures.some((e) => e.field.includes("prompt") && e.category === "ai_prompt"));
  assert.ok(deepRes.readinessScore >= 0 && deepRes.readinessScore <= 100);

  // 256 KB boundary: 262,144 bytes allowed, 262,145 bytes and multi-byte UTF-8 > 262,144 rejected
  const baseYaml = "openapi: 3.0.3\npaths: {}\n# ";
  const exactSpec = baseYaml + "a".repeat(262_144 - Buffer.byteLength(baseYaml, "utf8"));
  assert.equal(Buffer.byteLength(exactSpec, "utf8"), 262_144);
  const ok256 = analyzer.analyzeExposures({ specText: exactSpec });
  assert.equal(ok256.readinessScore, 100);

  const overSpec = exactSpec + "a";
  assert.equal(Buffer.byteLength(overSpec, "utf8"), 262_145);
  assert.throws(
    () => analyzer.analyzeExposures({ specText: overSpec }),
    (err) => err instanceof analyzer.ExposureParseError && err.code === "INPUT_TOO_LARGE",
  );

  // Multi-byte UTF-8: char length 131,080 < 262,144, byte length > 262,144
  const utf8OverSpec = baseYaml + "é".repeat(131_080);
  assert.ok(utf8OverSpec.length < 262_144);
  assert.ok(Buffer.byteLength(utf8OverSpec, "utf8") > 262_144);
  assert.throws(
    () => analyzer.analyzeExposures({ specText: utf8OverSpec }),
    (err) => err instanceof analyzer.ExposureParseError && err.code === "INPUT_TOO_LARGE",
  );

  const exactLog = "info=ok " + "x".repeat(262_144 - 8);
  assert.equal(Buffer.byteLength(exactLog, "utf8"), 262_144);
  assert.doesNotThrow(() => analyzer.analyzeExposures({ logText: exactLog }));
  assert.throws(
    () => analyzer.analyzeExposures({ logText: exactLog + "x" }),
    (err) => err instanceof analyzer.ExposureParseError && err.code === "INPUT_TOO_LARGE",
  );

  // /api/scan 600 KB body limit
  const hugeReq = makeNextRequest("https://withnen.com/api/scan", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ logText: "a".repeat(620_000) }),
  });
  const hugeRes = await POST(hugeReq);
  assert.equal(hugeRes.status, 400);

  // Secret redaction verification
  assert.equal(analyzer.redactValue("a"), "***");
  assert.equal(analyzer.redactValue("ab"), "***");
  assert.equal(analyzer.redactValue("abc"), "ab***");
  assert.equal(analyzer.redactValue('"secret_val_999"'), "se***");

  const secretTokens = [
    "MyUltraSecretPass987",
    "sk_live_51Habcdef1234567890",
    "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SigPartHere",
    "987-65-4321",
    "4111222233334444",
  ];
  const logWithSecrets = [
    `POST /v1/auth password="${secretTokens[0]}" api_key=${secretTokens[1]}`,
    `Bearer ${secretTokens[2]} ssn=${secretTokens[3]}`,
    JSON.stringify({ method: "POST", path: "/v1/pay", cardNumber: secretTokens[4] }),
  ].join("\n");
  const redactedRes = analyzer.analyzeExposures({ logText: logWithSecrets });
  assert.ok(redactedRes.exposures.length >= 4);
  const dump = JSON.stringify(redactedRes);
  for (const secret of secretTokens) {
    assert.equal(dump.includes(secret), false, `Secret leaked unredacted: ${secret}`);
  }
});

// ---------------------------------------------------------------------------
// 4. report-generator.ts PDF escaping, non-ASCII, multi-page xref, CycloneDX 1.5
// ---------------------------------------------------------------------------

test("Challenger P4: report-generator.ts escapes PDF literals, strips non-ASCII, builds valid multi-page xref, and emits CycloneDX 1.5", async () => {
  const analyzer = await loadWwwModule("apps/www/src/lib/exposure-analyzer.ts");
  const { buildCbomJson, buildPdfReport, escapePdfText, sanitizePdfAscii } =
    await loadWwwModule("apps/www/src/lib/report-generator.ts");

  assert.equal(sanitizePdfAscii("Café €100 🚀\n\x00\x7f"), "Caf   100      ");
  assert.equal(escapePdfText("a(b)\\c"), "a\\(b\\)\\\\c");

  // Build realistic ScanResult with 65 exposures to force multi-page PDF + special chars
  const baseScan = analyzer.analyzeExposures({
    specText: JSON.stringify({
      openapi: "3.0.3",
      paths: {
        "/v1/users(prod)\\v2": {
          post: {
            requestBody: {
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      apiKey: { type: "string" },
                      ssn: { type: "string" },
                      cardNumber: { type: "string" },
                      prompt: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    }),
    tlsProbe: {
      targetUrl: "https://api.acme.io/v1(edge)\\test",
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
        certificate: {
          subject: "CN=api.acme.io (EU\\Prod) — Café €",
          issuer: "DigiCert",
          validFrom: "2026-01-01",
          validTo: "2027-01-01",
          daysRemaining: 365,
          fingerprint256: "AA:BB:CC",
        },
      },
      pqProbe: {
        recordType: "ServerHello",
        negotiatedVersion: "TLSv1.3",
        cipherSuite: "TLS_AES_256_GCM_SHA384",
        selectedGroupHex: "0x11ec",
        selectedGroupName: "X25519MLKEM768",
        hybridPqSupported: true,
        pqDraft: false,
        keyShareLength: 1216,
      },
      http: {
        reachable: true,
        statusCode: 200,
        server: "cloudflare",
        cfRay: "12345",
        via: null,
        nenHeaders: { "x-nen-protocol": "v3" },
        nenEndpointDetected: true,
        error: null,
      },
    },
  });

  // Expand to 65 exposures to verify multi-page pagination
  while (baseScan.exposures.length < 65) {
    baseScan.exposures.push({
      id: `extra-${baseScan.exposures.length + 1}`,
      source: "log",
      category: "auth",
      location: `line ${baseScan.exposures.length} (fn\\call) Café €`,
      field: "token(raw)\\hex",
      sample: "ab***",
      severity: "critical",
      recommendation: "Add TLS + Nen.",
    });
  }
  baseScan.summary.totalExposures = baseScan.exposures.length;

  const cbom = buildCbomJson(baseScan);
  assert.equal(cbom.bomFormat, "CycloneDX");
  assert.equal(cbom.specVersion, "1.5");
  assert.match(cbom.serialNumber, /^urn:uuid:[0-9a-f-]{36}$/);
  assert.equal(cbom.version, 1);
  assert.ok(cbom.metadata.timestamp);
  assert.ok(Array.isArray(cbom.metadata.tools.components) && cbom.metadata.tools.components.length > 0);
  assert.equal(cbom.metadata.component.name, "https://api.acme.io/v1(edge)\\test");
  assert.ok(cbom.components.some((c) => c["bom-ref"] === "tls-channel"));
  assert.ok(cbom.components.some((c) => c["bom-ref"] === "tls-key-exchange"));
  assert.ok(cbom.components.some((c) => c["bom-ref"] === "x509-leaf-certificate"));
  assert.ok(cbom.components.some((c) => c["bom-ref"] === "nen-payload-layer"));
  assert.ok(cbom.properties.some((p) => p.name === "nen:readinessScore"));

  const pdfBuf = buildPdfReport(baseScan);
  const pdfStr = pdfBuf.toString("latin1");
  assert.ok(pdfStr.startsWith("%PDF-1.4\n"));
  assert.ok(pdfStr.endsWith("%%EOF\n"));
  assert.ok(pdfStr.includes("\\(") && pdfStr.includes("\\)") && pdfStr.includes("\\\\"));

  // Check multi-page /Count >= 2 and zero non-ASCII bytes in content streams
  const countMatch = pdfStr.match(/\/Count (\d+)/);
  assert.ok(countMatch && Number(countMatch[1]) >= 2, "Expected multi-page PDF");
  for (const match of pdfStr.matchAll(/stream\n([\s\S]*?)\nendstream/g)) {
    const streamContent = match[1];
    for (let i = 0; i < streamContent.length; i++) {
      const code = streamContent.charCodeAt(i);
      assert.ok(
        code === 10 || (code >= 0x20 && code <= 0x7e),
        `Found non-ASCII/control byte 0x${code.toString(16)} in PDF stream`,
      );
    }
  }

  // Exact xref offsets
  const xrefMatch = pdfStr.match(/xref\n0 (\d+)\n([\s\S]*?)\ntrailer/);
  assert.ok(xrefMatch);
  const totalObjs = Number(xrefMatch[1]);
  const lines = xrefMatch[2].trim().split("\n");
  assert.equal(lines.length, totalObjs);
  for (let i = 1; i < totalObjs; i++) {
    const off = Number(lines[i].slice(0, 10));
    assert.ok(
      pdfBuf.subarray(off, off + 20).toString("latin1").startsWith(`${i} 0 obj\n`),
      `Invalid xref offset for object ${i}`,
    );
  }
});

// ---------------------------------------------------------------------------
// 5. Stripe HMAC, license tampering/expiry, meta-capi, and 503 routes
// ---------------------------------------------------------------------------

test("Challenger P5a: Stripe webhook HMAC rejects tampering and expired/future timestamps (>300s)", async () => {
  const { verifyStripeWebhookSignature } = await loadWwwModule("apps/www/src/lib/stripe.ts");
  const secret = "whsec_challenger_secret";
  const body = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" });
  const now = Math.floor(Date.now() / 1000);

  const sign = (ts, payload, sec = secret) =>
    crypto.createHmac("sha256", sec).update(`${ts}.${payload}`, "utf8").digest("hex");

  assert.equal(verifyStripeWebhookSignature(body, `t=${now},v1=${sign(now, body)}`, secret), true);
  assert.equal(
    verifyStripeWebhookSignature(body, `t=${now - 300},v1=${sign(now - 300, body)}`, secret),
    true,
  );
  assert.equal(
    verifyStripeWebhookSignature(body, `t=${now + 300},v1=${sign(now + 300, body)}`, secret),
    true,
  );
  // Expired / future beyond 300s
  assert.equal(
    verifyStripeWebhookSignature(body, `t=${now - 301},v1=${sign(now - 301, body)}`, secret),
    false,
  );
  assert.equal(
    verifyStripeWebhookSignature(body, `t=${now + 301},v1=${sign(now + 301, body)}`, secret),
    false,
  );
  // Tampered body or signature
  const validSig = sign(now, body);
  assert.equal(verifyStripeWebhookSignature(body + " ", `t=${now},v1=${validSig}`, secret), false);
  const flippedChar = validSig[0] === "a" ? "b" : "a";
  assert.equal(
    verifyStripeWebhookSignature(body, `t=${now},v1=${flippedChar}${validSig.slice(1)}`, secret),
    false,
  );
  assert.equal(verifyStripeWebhookSignature(body, `t=${now},v1=not-hex`, secret), false);
  assert.equal(verifyStripeWebhookSignature(body, `t=${now}abc,v1=${validSig}`, secret), false);
  assert.equal(verifyStripeWebhookSignature(body, null, secret), false);
  assert.equal(verifyStripeWebhookSignature(body, `t=${now},v1=${validSig}`, ""), false);
  // Multi-v1 rotation support
  assert.equal(
    verifyStripeWebhookSignature(body, `t=${now},v1=${"0".repeat(64)},v1=${validSig}`, secret),
    true,
  );
});

test("Challenger P5b: gateway issueLicense / verifyLicense rejects tampered claims, tampered signatures, revoked IDs, and expired tokens", async () => {
  const req = getWorkspaceRequire();
  const gateway = req(path.join(REPO_ROOT, "packages/nen-gateway/dist/index.js"));
  const seal = req(path.join(REPO_ROOT, "packages/nen-seal/dist/index.js"));
  const coreCrypto = req("@withnen/core-crypto");

  const kp = seal.generateSigningKeypair();
  const pkB64 = coreCrypto.nen_to_base64(kp.publicKey);
  const now = 1_800_000_000;
  const token = gateway.issueLicense(
    {
      id: "lic_chal_1",
      sub: "sec@acme.io",
      plan: "cloud",
      features: ["proxy", "metrics", "audit"],
      iat: now - 60,
      exp: now + 600,
    },
    kp.secretKey,
  );

  // Active right before exp
  assert.equal(
    gateway.verifyLicense(token, { authorityPublicKeyB64: pkB64, nowSeconds: now + 599 }).state,
    "active",
  );
  // Expired at exact exp and after exp
  assert.equal(
    gateway.verifyLicense(token, { authorityPublicKeyB64: pkB64, nowSeconds: now + 600 }).state,
    "expired",
  );
  assert.equal(
    gateway.verifyLicense(token, { authorityPublicKeyB64: pkB64, nowSeconds: now + 601 }).state,
    "expired",
  );
  // Revoked
  assert.equal(
    gateway.verifyLicense(token, {
      authorityPublicKeyB64: pkB64,
      nowSeconds: now,
      revokedIds: ["lic_chal_1"],
    }).state,
    "revoked",
  );
  // Claims tampering (escalate plan to team)
  const [, sigPart] = token.slice("nen_lic_".length).split(".");
  const forgedClaims = Buffer.from(
    JSON.stringify({
      id: "lic_chal_1",
      sub: "sec@acme.io",
      plan: "team",
      features: ["proxy", "metrics", "tracing", "audit", "tls", "sso"],
      iat: now - 60,
      exp: now + 999999,
      iss: "nen-license-authority",
    }),
  ).toString("base64url");
  assert.equal(
    gateway.verifyLicense(`nen_lic_${forgedClaims}.${sigPart}`, {
      authorityPublicKeyB64: pkB64,
      nowSeconds: now,
    }).state,
    "invalid",
  );
  // Signature tampering
  const badSig = (sigPart[0] === "A" ? "B" : "A") + sigPart.slice(1);
  assert.equal(
    gateway.verifyLicense(`nen_lic_${token.slice("nen_lic_".length).split(".")[0]}.${badSig}`, {
      authorityPublicKeyB64: pkB64,
      nowSeconds: now,
    }).state,
    "invalid",
  );
  // Malformed tokens
  assert.equal(gateway.verifyLicense("", { authorityPublicKeyB64: pkB64 }).state, "missing");
  assert.equal(gateway.verifyLicense("bad_prefix", { authorityPublicKeyB64: pkB64 }).state, "invalid");
  assert.equal(gateway.verifyLicense("nen_lic_nodot", { authorityPublicKeyB64: pkB64 }).state, "invalid");
});

test("Challenger P5c: meta-capi rejects invalid event names and all API routes return honest 503 when env vars are missing", async () => {
  const checkoutRoute = await loadWwwModule("apps/www/src/app/api/checkout/route.ts");
  const sessionRoute = await loadWwwModule("apps/www/src/app/api/checkout/session/route.ts");
  const assessmentRoute = await loadWwwModule("apps/www/src/app/api/assessment/route.ts");
  const metaCapiRoute = await loadWwwModule("apps/www/src/app/api/meta-capi/route.ts");
  const scanReportRoute = await loadWwwModule("apps/www/src/app/api/scan/report/route.ts");

  await withEnv(UNSET_ALL_ENV, async () => {
    // meta-capi invalid event names (including prototype keys) -> 400
    for (const badName of ["Purchase", "Lead", "__proto__", "constructor", "toString", "", "   ", 42]) {
      const req = makeNextRequest("https://withnen.com/api/meta-capi", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ eventName: badName }),
      });
      const res = await metaCapiRoute.POST(req);
      assert.equal(res.status, 400, `meta-capi must return 400 for ${String(badName)}`);
    }

    // meta-capi missing PIXEL_ID or ACCESS_TOKEN -> 503
    for (const partialEnv of [
      {},
      { META_PIXEL_ID: "123456" },
      { META_CAPI_ACCESS_TOKEN: "EAAB_tok" },
    ]) {
      await withEnv(partialEnv, async () => {
        const res = await metaCapiRoute.POST(
          makeNextRequest("https://withnen.com/api/meta-capi", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ eventName: "ScanCompleted" }),
          }),
        );
        assert.equal(res.status, 503);
        const json = await res.json();
        assert.equal(json.ok, false);
        assert.equal(json.configured, false);
      });
    }

    // POST /api/checkout -> 503 when key or price ID missing
    for (const partialEnv of [
      {},
      { STRIPE_SECRET_KEY: "sk_test_123" },
    ]) {
      await withEnv(partialEnv, async () => {
        const res = await checkoutRoute.POST(
          makeNextRequest("https://withnen.com/api/checkout", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ tier: "cloud" }),
          }),
        );
        assert.equal(res.status, 503);
        const json = await res.json();
        assert.equal(json.ok, false);
        assert.equal(json.configured, false);
      });
    }

    // GET /api/checkout/session -> 503 when STRIPE_SECRET_KEY or NEN_LICENSE_SIGNING_KEY missing
    for (const partialEnv of [
      {},
      { STRIPE_SECRET_KEY: "sk_test_123" },
      { NEN_LICENSE_SIGNING_KEY: "AAAA" },
    ]) {
      await withEnv(partialEnv, async () => {
        const res = await sessionRoute.GET(
          makeNextRequest("https://withnen.com/api/checkout/session?session_id=cs_123"),
        );
        assert.equal(res.status, 503);
        const json = await res.json();
        assert.equal(json.ok, false);
        assert.equal(json.configured, false);
      });
    }

    // POST /api/checkout/session -> 503 without STRIPE_WEBHOOK_SECRET
    const whRes = await sessionRoute.POST(
      makeNextRequest("https://withnen.com/api/checkout/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    );
    assert.equal(whRes.status, 503);
    assert.equal((await whRes.json()).configured, false);

    // POST /api/assessment -> 503 when no sink (and when RESEND_API_KEY lacks LEADS_TO_EMAIL)
    await withEnv({ RESEND_API_KEY: "re_123" }, async () => {
      const res = await assessmentRoute.POST(
        makeNextRequest("https://withnen.com/api/assessment", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: "Alice",
            workEmail: "alice@acme.io",
            company: "Acme",
            stack: "Next.js",
            timeline: "30 days",
          }),
        }),
      );
      assert.equal(res.status, 503);
      const json = await res.json();
      assert.equal(json.ok, false);
      assert.equal(json.configured, false);
      assert.equal(json.delivered, false);
    });

    // POST /api/scan/report -> 503 without lead sinks
    const repRes = await scanReportRoute.POST(
      makeNextRequest("https://withnen.com/api/scan/report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          workEmail: "alice@acme.io",
          scanResult: { readinessScore: 70, exposures: [] },
        }),
      }),
    );
    assert.equal(repRes.status, 503);
    const repJson = await repRes.json();
    assert.equal(repJson.ok, false);
    assert.equal(repJson.configured, false);
    assert.equal(repJson.delivered, false);
  });
});

// ---------------------------------------------------------------------------
// 6. withnen-scan/scan.mjs CLI flags & vanta-drata/export-evidence.mjs
// ---------------------------------------------------------------------------

test("Challenger P6a: scan.mjs CLI flags, SSRF exit 1, fail-below-score, GITHUB_OUTPUT, and CycloneDX 1.5", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nen-scan-cli-"));
  const specPath = path.join(tmpDir, "spec.yaml");
  const logPath = path.join(tmpDir, "app.log");
  const cbomPath = path.join(tmpDir, "out/cbom.json");
  const ghOut = path.join(tmpDir, "gh_out.txt");
  const ghSummary = path.join(tmpDir, "gh_summary.md");

  fs.writeFileSync(
    specPath,
    [
      "openapi: 3.0.3",
      "paths:",
      "  /v1/checkout:",
      "    post:",
      "      requestBody:",
      "        content:",
      "          application/json:",
      "            schema:",
      "              $ref: '#/components/schemas/PayReq'",
      "components:",
      "  schemas:",
      "    PayReq:",
      "      type: object",
      "      properties:",
      "        card_number:",
      "          type: string",
      "        api_key:",
      "          type: string",
      "        next:",
      "          $ref: '#/components/schemas/PayReq'",
    ].join("\n"),
  );
  fs.writeFileSync(
    logPath,
    '2026-12-06 POST /v1/checkout api_key=sk_live_TopSecret123456 ssn=123-45-6789\n',
  );
  fs.writeFileSync(ghOut, "");
  fs.writeFileSync(ghSummary, "");

  try {
    // --help exits 0
    const helpRes = spawnSync(process.execPath, [SCAN_SCRIPT, "--help"], { encoding: "utf8" });
    assert.equal(helpRes.status, 0);
    assert.match(helpRes.stdout, /Usage: scan\.mjs/);

    // No input exits 1
    const emptyRes = spawnSync(process.execPath, [SCAN_SCRIPT], {
      cwd: tmpDir,
      env: { ...process.env, INPUT_URL: "", INPUT_SPEC_FILE: "", INPUT_LOG_FILE: "" },
      encoding: "utf8",
    });
    assert.equal(emptyRes.status, 1);

    // Invalid fail-below-score exits 1
    for (const badThresh of ["-1", "101", "nan"]) {
      const badThreshRes = spawnSync(
        process.execPath,
        [SCAN_SCRIPT, "--spec-file", specPath, "--fail-below-score", badThresh],
        { cwd: tmpDir, encoding: "utf8" },
      );
      assert.equal(badThreshRes.status, 1, `Expected exit 1 for threshold=${badThresh}`);
    }

    // Valid CLI run with --json + --cbom-output + GITHUB_OUTPUT + GITHUB_STEP_SUMMARY
    const okRes = spawnSync(
      process.execPath,
      [
        SCAN_SCRIPT,
        "--spec-file",
        specPath,
        "--log-file",
        logPath,
        "--cbom-output",
        cbomPath,
        "--fail-below-score",
        "0",
        "--json",
      ],
      {
        cwd: tmpDir,
        env: {
          ...process.env,
          GITHUB_OUTPUT: ghOut,
          GITHUB_STEP_SUMMARY: ghSummary,
        },
        encoding: "utf8",
      },
    );
    assert.equal(okRes.status, 0, `scan.mjs failed: ${okRes.stderr}`);
    const parsedOut = JSON.parse(okRes.stdout);
    assert.ok(parsedOut.readinessScore < 100);
    assert.equal(JSON.stringify(parsedOut).includes("sk_live_TopSecret123456"), false);
    assert.equal(JSON.stringify(parsedOut).includes("123-45-6789"), false);

    const cbom = JSON.parse(fs.readFileSync(cbomPath, "utf8"));
    assert.equal(cbom.bomFormat, "CycloneDX");
    assert.equal(cbom.specVersion, "1.5");
    assert.match(fs.readFileSync(ghOut, "utf8"), /readiness-score=/);
    assert.match(fs.readFileSync(ghSummary, "utf8"), /WithNen PQC & Exposure Scan/);

    // Enforce threshold failure
    const failRes = spawnSync(
      process.execPath,
      [
        SCAN_SCRIPT,
        "--spec-file",
        specPath,
        "--cbom-output",
        cbomPath,
        "--fail-below-score",
        "100",
      ],
      { cwd: tmpDir, encoding: "utf8" },
    );
    assert.equal(failRes.status, 1);

    // SSRF via --url CLI flag exits 1
    for (const ssrfUrl of [
      "http://example.com",
      "https://user:pass@example.com",
      "https://100.64.0.1",
      "https://[::ffff:7f00:1]",
      "https://[64:ff9b::1]",
      "https://[ff02::1]",
    ]) {
      const ssrfRes = spawnSync(
        process.execPath,
        [SCAN_SCRIPT, "--url", ssrfUrl, "--cbom-output", cbomPath],
        { cwd: tmpDir, encoding: "utf8" },
      );
      assert.equal(ssrfRes.status, 1, `CLI --url ${ssrfUrl} must fail with exit 1`);
    }

    // Tab-indented YAML (space + tab) must be rejected cleanly
    const tabSpecPath = path.join(tmpDir, "tab.yaml");
    fs.writeFileSync(tabSpecPath, "openapi: 3.0.3\n  \tpaths: {}\n");
    const tabRes = spawnSync(
      process.execPath,
      [SCAN_SCRIPT, "--spec-file", tabSpecPath, "--cbom-output", cbomPath],
      { cwd: tmpDir, encoding: "utf8" },
    );
    assert.equal(tabRes.status, 1, "scan.mjs must reject YAML lines with space+tab indentation");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Challenger P6b: integrations/vanta-drata/export-evidence.mjs handles ephemeral attestation, pre-chained NDJSON, tampered chains, and unchained events", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nen-vanta-chal-"));
  const chainedPath = path.join(tmpDir, "chained.ndjson");
  const tamperedPath = path.join(tmpDir, "tampered.ndjson");
  const unchainedPath = path.join(tmpDir, "unchained.ndjson");
  const outPath = path.join(tmpDir, "bundle.json");

  const req = getWorkspaceRequire();
  const { AuditLog } = req(path.join(REPO_ROOT, "packages/nen-gateway/dist/index.js"));
  const log = new AuditLog();
  log.append({ type: "handshake", sessionId: "s1", method: "POST", path: "/api/nen/handshake", status: 200 });
  log.append({ type: "rotate", sessionId: "s1", method: "POST", path: "/api/nen/rotate", status: 200 });
  log.append({ type: "auth.failed", sessionId: "s1", method: "POST", path: "/v1/pay", status: 401, code: "ISO-3004" });
  log.append({ type: "terminate", sessionId: "s1", method: "POST", path: "/api/nen/terminate", status: 200 });
  const exported = log.export();

  fs.writeFileSync(
    chainedPath,
    exported.records.map((r) => JSON.stringify(r)).join("\n") + "\n",
  );
  const tamperedRecords = exported.records.map((r, i) =>
    i === 1 ? { ...r, status: 500 } : r,
  );
  fs.writeFileSync(
    tamperedPath,
    tamperedRecords.map((r) => JSON.stringify(r)).join("\n") + "\n",
  );
  fs.writeFileSync(
    unchainedPath,
    [
      JSON.stringify({ type: "handshake_ok", ts: 1700000000000, sessionId: "s2" }),
      JSON.stringify({ type: "request_ok", ts: 1700000001000, sessionId: "s2" }),
    ].join("\n") + "\n",
  );

  try {
    // 1. --help exits 0
    const helpRes = spawnSync(process.execPath, [EXPORT_EVIDENCE_SCRIPT, "--help"], {
      encoding: "utf8",
    });
    assert.equal(helpRes.status, 0);

    // 2. Valid chained NDJSON + --ephemeral-attestation + --security-mode pqc-only
    const validRes = spawnSync(
      process.execPath,
      [
        EXPORT_EVIDENCE_SCRIPT,
        "--audit-log",
        chainedPath,
        "--endpoint",
        "https://gw.acme.io",
        "--security-mode",
        "pqc-only",
        "--from",
        "2026-01-01T00:00:00Z",
        "--to",
        "2026-12-31T00:00:00Z",
        "--ephemeral-attestation",
        "--out",
        outPath,
      ],
      { cwd: tmpDir, encoding: "utf8" },
    );
    assert.equal(validRes.status, 0, validRes.stderr);
    const bundle = JSON.parse(fs.readFileSync(outPath, "utf8"));
    assert.equal(bundle.auditExport.integrity.valid, true);
    assert.equal(bundle.attestation.configured, true);
    assert.equal(bundle.attestation.verified, true);
    assert.equal(bundle.attestation.ephemeralTestKey, true);
    assert.equal(bundle.attestation.attestation.securityMode, "pqc-only");
    assert.ok(
      bundle.controlEvaluations.SOC2.every((c) => c.status === "evidence_present"),
      "All SOC2 controls should report evidence_present",
    );

    // 3. Tampered pre-chained NDJSON -> integrity.valid === false and integrity_failed
    const tamperedStdout = execFileSync(
      process.execPath,
      [EXPORT_EVIDENCE_SCRIPT, "--audit-log", tamperedPath, "--ephemeral-attestation"],
      { cwd: tmpDir, encoding: "utf8" },
    );
    const tamperedBundle = JSON.parse(tamperedStdout);
    assert.equal(tamperedBundle.auditExport.integrity.valid, false);
    assert.ok(
      tamperedBundle.controlEvaluations.SOC2.every((c) => c.status === "integrity_failed"),
    );

    // 4. Unchained NDJSON -> ingested and integrity.valid === true
    const unchainedStdout = execFileSync(
      process.execPath,
      [EXPORT_EVIDENCE_SCRIPT, "--audit-log", unchainedPath],
      { cwd: tmpDir, encoding: "utf8" },
    );
    const unchainedBundle = JSON.parse(unchainedStdout);
    assert.equal(unchainedBundle.auditExport.integrity.valid, true);
    assert.equal(unchainedBundle.attestation.configured, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

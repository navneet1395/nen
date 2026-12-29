import crypto from "node:crypto";
import dns from "node:dns/promises";
import https from "node:https";
import net from "node:net";
import tls from "node:tls";

const SOCKET_TIMEOUT_MS = 6000;
const HEAD_TIMEOUT_MS = 4000;
const MLKEM768_Q = 3329;
const MLKEM768_COEFF_COUNT = 768;
const MLKEM768_T_BYTES = 1152;
const MLKEM768_RHO_BYTES = 32;
const X25519_PUB_BYTES = 32;
const X25519_MLKEM768_SHARE_BYTES =
  MLKEM768_T_BYTES + MLKEM768_RHO_BYTES + X25519_PUB_BYTES; // 1216

const HELLO_RETRY_REQUEST_RANDOM = Buffer.from(
  "CF21AD74E59A6111BE1D8C021E65B891C2A211167ABB8C5E079E09E2C8A8339C",
  "hex",
);

export type TlsProbeErrorCode =
  | "INVALID_URL"
  | "SSRF_BLOCKED"
  | "DNS_FAILED"
  | "UNREACHABLE";

export class TlsProbeError extends Error {
  readonly status: 400 | 502;
  readonly code: TlsProbeErrorCode;

  constructor(status: 400 | 502, code: TlsProbeErrorCode, message: string) {
    super(message);
    this.name = "TlsProbeError";
    this.status = status;
    this.code = code;
  }
}

export interface ValidatedTarget {
  url: string;
  hostname: string;
  port: number;
  path: string;
  hostHeader: string;
  resolvedIp: string;
  ipFamily: 4 | 6;
}

export interface TlsConnectionInfo {
  protocol: string | null;
  cipherName: string | null;
  cipherVersion: string | null;
  authorized: boolean;
  authorizationError: string | null;
  certificate: {
    subject: string | null;
    issuer: string | null;
    validFrom: string | null;
    validTo: string | null;
    daysRemaining: number | null;
    fingerprint256: string | null;
  } | null;
}

export interface PqKeyShareInfo {
  recordType: "ServerHello" | "HelloRetryRequest" | "Alert" | "Unknown";
  negotiatedVersion: string | null;
  cipherSuite: string | null;
  selectedGroupHex: string | null;
  selectedGroupName: string | null;
  hybridPqSupported: boolean;
  pqDraft: boolean;
  keyShareLength: number | null;
  alertDescription?: string | null;
}

export interface HttpHeadInfo {
  reachable: boolean;
  statusCode: number | null;
  server: string | null;
  cfRay: string | null;
  via: string | null;
  nenHeaders: Record<string, string>;
  nenEndpointDetected: boolean;
  error?: string | null;
}

export interface TlsProbeResult {
  targetUrl: string;
  hostname: string;
  port: number;
  resolvedIp: string;
  tls: TlsConnectionInfo;
  pqProbe: PqKeyShareInfo;
  http: HttpHeadInfo;
  probedAt: string;
}

function parseIpv4ToUint32(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    value = ((value << 8) | octet) >>> 0;
  }
  return value >>> 0;
}

function isBlockedIpv4Uint32(ip: number): boolean {
  const firstOctet = ip >>> 24;
  const topTwo = ip >>> 16;
  const topThree = ip >>> 8;
  const topNibble = ip >>> 28;

  if (firstOctet === 0) return true; // 0.0.0.0/8
  if (firstOctet === 10) return true; // 10.0.0.0/8
  if (((ip & 0xffc00000) >>> 0) === 0x64400000) return true; // 100.64.0.0/10
  if (firstOctet === 127) return true; // 127.0.0.0/8
  if (topTwo === 0xa9fe) return true; // 169.254.0.0/16
  if (((ip & 0xfff00000) >>> 0) === 0xac100000) return true; // 172.16.0.0/12
  if (topThree === 0xc00000) return true; // 192.0.0.0/24
  if (topTwo === 0xc0a8) return true; // 192.168.0.0/16
  if (topNibble === 0xe) return true; // 224.0.0.0/4
  if (topNibble === 0xf) return true; // 240.0.0.0/4
  return false;
}

export function parseIpv6Hextets(rawIp: string): number[] | null {
  const withoutZone = rawIp.split("%")[0].trim().toLowerCase();
  if (!withoutZone || !withoutZone.includes(":")) return null;

  const doubleColonParts = withoutZone.split("::");
  if (doubleColonParts.length > 2) return null;

  const expandSegment = (segment: string): number[] | null => {
    if (!segment) return [];
    const tokens = segment.split(":");
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.includes(".")) {
        if (i !== tokens.length - 1) return null;
        const ipv4 = parseIpv4ToUint32(token);
        if (ipv4 === null) return null;
        out.push((ipv4 >>> 16) & 0xffff, ipv4 & 0xffff);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
        out.push(parseInt(token, 16));
      }
    }
    return out;
  };

  if (doubleColonParts.length === 1) {
    const hextets = expandSegment(doubleColonParts[0]);
    if (!hextets || hextets.length !== 8) return null;
    return hextets;
  }

  const left = expandSegment(doubleColonParts[0]);
  const right = expandSegment(doubleColonParts[1]);
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

export function isBlockedIp(rawIp: string): boolean {
  const cleaned = rawIp.replace(/^\[|\]$/g, "").split("%")[0].trim();
  const ipv4 = parseIpv4ToUint32(cleaned);
  if (ipv4 !== null) {
    return isBlockedIpv4Uint32(ipv4);
  }

  const hextets = parseIpv6Hextets(cleaned);
  if (!hextets) return true;

  const allZeroPrefix5 =
    hextets[0] === 0 &&
    hextets[1] === 0 &&
    hextets[2] === 0 &&
    hextets[3] === 0 &&
    hextets[4] === 0;

  // ::/128 (unspecified)
  if (allZeroPrefix5 && hextets[5] === 0 && hextets[6] === 0 && hextets[7] === 0) {
    return true;
  }

  // ::1/128 (loopback)
  if (allZeroPrefix5 && hextets[5] === 0 && hextets[6] === 0 && hextets[7] === 1) {
    return true;
  }

  // ::ffff:0:0/96 (IPv4-mapped IPv6, dotted or hex)
  if (allZeroPrefix5 && hextets[5] === 0xffff) {
    const mappedIpv4 = ((hextets[6] << 16) | hextets[7]) >>> 0;
    return isBlockedIpv4Uint32(mappedIpv4);
  }

  // ::/96 (deprecated IPv4-compatible IPv6)
  if (allZeroPrefix5 && hextets[5] === 0) {
    const compatIpv4 = ((hextets[6] << 16) | hextets[7]) >>> 0;
    return isBlockedIpv4Uint32(compatIpv4);
  }

  // fc00::/7 (unique local)
  if ((hextets[0] & 0xfe00) === 0xfc00) {
    return true;
  }

  // fe80::/10 (link-local)
  if ((hextets[0] & 0xffc0) === 0xfe80) {
    return true;
  }

  // ff00::/8 (multicast)
  if ((hextets[0] & 0xff00) === 0xff00) {
    return true;
  }

  // 64:ff9b::/96 (NAT64)
  if (
    hextets[0] === 0x0064 &&
    hextets[1] === 0xff9b &&
    hextets[2] === 0 &&
    hextets[3] === 0 &&
    hextets[4] === 0 &&
    hextets[5] === 0
  ) {
    return true;
  }

  return false;
}

export function validateTargetUrl(rawUrl: string): {
  parsed: URL;
  hostname: string;
  port: number;
  path: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new TlsProbeError(
      400,
      "INVALID_URL",
      "Enter a valid HTTPS URL under 2048 characters.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new TlsProbeError(
      400,
      "INVALID_URL",
      "Target URL syntax is invalid.",
    );
  }

  if (parsed.protocol !== "https:") {
    throw new TlsProbeError(
      400,
      "INVALID_URL",
      "Target URL must use the https: protocol.",
    );
  }

  if (parsed.username || parsed.password) {
    throw new TlsProbeError(
      400,
      "INVALID_URL",
      "Target URL must not include user credentials.",
    );
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").trim();
  if (!hostname || /[\s\\/@]/.test(hostname)) {
    throw new TlsProbeError(
      400,
      "INVALID_URL",
      "Target URL must include a valid hostname.",
    );
  }

  let port = 443;
  if (parsed.port) {
    if (!/^\d+$/.test(parsed.port)) {
      throw new TlsProbeError(400, "INVALID_URL", "Target port is invalid.");
    }
    port = Number(parsed.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new TlsProbeError(
        400,
        "INVALID_URL",
        "Target port must stay between 1 and 65535.",
      );
    }
  }

  const path = `${parsed.pathname || "/"}${parsed.search || ""}`;
  return { parsed, hostname, port, path };
}

export async function validateAndResolveTarget(
  rawUrl: string,
): Promise<ValidatedTarget> {
  const { parsed, hostname, port, path } = validateTargetUrl(rawUrl);

  const literalFamily = net.isIP(hostname);
  if (literalFamily !== 0) {
    if (isBlockedIp(hostname)) {
      throw new TlsProbeError(
        400,
        "SSRF_BLOCKED",
        "Scanner blocked a private, loopback, link-local, or reserved IP address.",
      );
    }
    return {
      url: parsed.toString(),
      hostname,
      port,
      path,
      hostHeader: parsed.host,
      resolvedIp: hostname,
      ipFamily: literalFamily === 6 ? 6 : 4,
    };
  }

  if (
    hostname.toLowerCase() === "localhost" ||
    hostname.toLowerCase().endsWith(".localhost") ||
    hostname.toLowerCase().endsWith(".internal")
  ) {
    throw new TlsProbeError(
      400,
      "SSRF_BLOCKED",
      "Scanner blocked a local or internal hostname.",
    );
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new TlsProbeError(
      502,
      "DNS_FAILED",
      `DNS lookup failed for ${hostname}.`,
    );
  }

  if (!records || records.length === 0) {
    throw new TlsProbeError(
      502,
      "DNS_FAILED",
      `DNS lookup returned no addresses for ${hostname}.`,
    );
  }

  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new TlsProbeError(
        400,
        "SSRF_BLOCKED",
        "Target host resolved to a blocked private, loopback, or reserved address.",
      );
    }
  }

  const chosen = records.find((r) => r.family === 4) ?? records[0];
  return {
    url: parsed.toString(),
    hostname,
    port,
    path,
    hostHeader: parsed.host,
    resolvedIp: chosen.address,
    ipFamily: chosen.family === 6 ? 6 : 4,
  };
}

function generateX25519RawPublicKey(): Buffer {
  const { publicKey } = crypto.generateKeyPairSync("x25519");
  const jwk = publicKey.export({ format: "jwk" });
  if (!jwk.x) {
    const spki = publicKey.export({ type: "spki", format: "der" });
    return Buffer.from(spki.subarray(spki.length - X25519_PUB_BYTES));
  }
  const raw = Buffer.from(jwk.x, "base64url");
  if (raw.length !== X25519_PUB_BYTES) {
    throw new Error("Generated X25519 public key length is invalid.");
  }
  return raw;
}

/**
 * Generate a valid 1216-byte X25519MLKEM768 key share per FIPS 203 Section 7.2.
 * Bytes 0..1151 contain 768 12-bit integers under 3329 packed via ByteEncode_12.
 * Bytes 1152..1183 hold 32 random rho bytes.
 * Bytes 1184..1215 hold a 32-byte raw X25519 public key.
 */
export function buildX25519Mlkem768KeyShare(): Buffer {
  const out = Buffer.allocUnsafe(X25519_MLKEM768_SHARE_BYTES);
  const coeffs = new Uint16Array(MLKEM768_COEFF_COUNT);
  for (let i = 0; i < MLKEM768_COEFF_COUNT; i++) {
    coeffs[i] = crypto.randomInt(0, MLKEM768_Q);
  }

  for (let i = 0; i < MLKEM768_COEFF_COUNT / 2; i++) {
    const a = coeffs[2 * i];
    const b = coeffs[2 * i + 1];
    const offset = i * 3;
    out[offset] = a & 0xff;
    out[offset + 1] = ((a >> 8) & 0x0f) | ((b & 0x0f) << 4);
    out[offset + 2] = (b >> 4) & 0xff;
  }

  crypto.randomBytes(MLKEM768_RHO_BYTES).copy(out, MLKEM768_T_BYTES);
  const x25519Pub = generateX25519RawPublicKey();
  x25519Pub.copy(out, MLKEM768_T_BYTES + MLKEM768_RHO_BYTES);
  return out;
}

function uint16Buffer(value: number): Buffer {
  const buf = Buffer.allocUnsafe(2);
  buf.writeUInt16BE(value, 0);
  return buf;
}

function wrapExtension(type: number, payload: Buffer): Buffer {
  return Buffer.concat([uint16Buffer(type), uint16Buffer(payload.length), payload]);
}

/**
 * Build an RFC 8446 TLS 1.3 ClientHello record advertising X25519MLKEM768 (0x11ec)
 * and X25519 (0x001d) key shares.
 */
export function buildTls13ClientHello(hostname: string): Buffer {
  const extensions: Buffer[] = [];

  // 0x0000 server_name (only for DNS hostnames per RFC 6066)
  if (net.isIP(hostname.replace(/^\[|\]$/g, "")) === 0) {
    const hostBytes = Buffer.from(hostname, "ascii");
    const entry = Buffer.concat([
      Buffer.from([0x00]),
      uint16Buffer(hostBytes.length),
      hostBytes,
    ]);
    const list = Buffer.concat([uint16Buffer(entry.length), entry]);
    extensions.push(wrapExtension(0x0000, list));
  }

  // 0x002b supported_versions: [0x0304]
  extensions.push(
    wrapExtension(0x002b, Buffer.from([0x02, 0x03, 0x04])),
  );

  // 0x000d signature_algorithms: 0x0403, 0x0804, 0x0807, 0x0401
  extensions.push(
    wrapExtension(
      0x000d,
      Buffer.from([
        0x00, 0x08,
        0x04, 0x03,
        0x08, 0x04,
        0x08, 0x07,
        0x04, 0x01,
      ]),
    ),
  );

  // 0x000a supported_groups: 0x11ec, 0x6399, 0x001d, 0x0017
  extensions.push(
    wrapExtension(
      0x000a,
      Buffer.from([
        0x00, 0x08,
        0x11, 0xec,
        0x63, 0x99,
        0x00, 0x1d,
        0x00, 0x17,
      ]),
    ),
  );

  // 0x0033 key_share: [0x11ec (1216 B), 0x001d (32 B)]
  const pqShare = buildX25519Mlkem768KeyShare();
  const x25519Share = generateX25519RawPublicKey();
  const shareEntries = Buffer.concat([
    uint16Buffer(0x11ec),
    uint16Buffer(pqShare.length),
    pqShare,
    uint16Buffer(0x001d),
    uint16Buffer(x25519Share.length),
    x25519Share,
  ]);
  extensions.push(
    wrapExtension(0x0033, Buffer.concat([uint16Buffer(shareEntries.length), shareEntries])),
  );

  const extensionsBlock = Buffer.concat(extensions);

  const clientRandom = crypto.randomBytes(32);
  const legacySessionId = crypto.randomBytes(32);
  const cipherSuites = Buffer.from([
    0x00, 0x0a,
    0x13, 0x01,
    0x13, 0x02,
    0x13, 0x03,
    0xc0, 0x2f,
    0xc0, 0x2b,
  ]);
  const compressionMethods = Buffer.from([0x01, 0x00]);

  const clientHelloBody = Buffer.concat([
    Buffer.from([0x03, 0x03]), // legacy_version TLS 1.2
    clientRandom,
    Buffer.from([legacySessionId.length]),
    legacySessionId,
    cipherSuites,
    compressionMethods,
    uint16Buffer(extensionsBlock.length),
    extensionsBlock,
  ]);

  const handshakeHeader = Buffer.allocUnsafe(4);
  handshakeHeader[0] = 0x01; // ClientHello
  handshakeHeader.writeUIntBE(clientHelloBody.length, 1, 3);
  const handshake = Buffer.concat([handshakeHeader, clientHelloBody]);

  const recordHeader = Buffer.allocUnsafe(5);
  recordHeader[0] = 0x16; // Handshake
  recordHeader[1] = 0x03;
  recordHeader[2] = 0x01;
  recordHeader.writeUInt16BE(handshake.length, 3);
  return Buffer.concat([recordHeader, handshake]);
}

function mapGroupMetadata(group: number): {
  name: string;
  hybridPqSupported: boolean;
  pqDraft: boolean;
} {
  switch (group) {
    case 0x11ec:
      return { name: "X25519MLKEM768", hybridPqSupported: true, pqDraft: false };
    case 0x6399:
      return {
        name: "X25519Kyber768Draft00",
        hybridPqSupported: true,
        pqDraft: true,
      };
    case 0x001d:
      return { name: "X25519", hybridPqSupported: false, pqDraft: false };
    case 0x0017:
      return { name: "secp256r1", hybridPqSupported: false, pqDraft: false };
    case 0x0018:
      return { name: "secp384r1", hybridPqSupported: false, pqDraft: false };
    case 0x0019:
      return { name: "secp521r1", hybridPqSupported: false, pqDraft: false };
    default:
      return {
        name: `0x${group.toString(16).padStart(4, "0")}`,
        hybridPqSupported: false,
        pqDraft: false,
      };
  }
}

function formatTlsVersion(ver: number): string {
  switch (ver) {
    case 0x0304:
      return "TLSv1.3";
    case 0x0303:
      return "TLSv1.2";
    case 0x0302:
      return "TLSv1.1";
    case 0x0301:
      return "TLSv1.0";
    default:
      return `0x${ver.toString(16).padStart(4, "0")}`;
  }
}

function formatCipherSuite(suite: number): string {
  switch (suite) {
    case 0x1301:
      return "TLS_AES_128_GCM_SHA256";
    case 0x1302:
      return "TLS_AES_256_GCM_SHA384";
    case 0x1303:
      return "TLS_CHACHA20_POLY1305_SHA256";
    case 0xc02f:
      return "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256";
    case 0xc02b:
      return "TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256";
    default:
      return `0x${suite.toString(16).padStart(4, "0")}`;
  }
}

function formatAlertDescription(code: number): string {
  const alerts: Record<number, string> = {
    0: "close_notify",
    10: "unexpected_message",
    40: "handshake_failure",
    47: "illegal_parameter",
    49: "access_denied",
    70: "protocol_version",
    71: "insufficient_security",
    80: "internal_error",
    112: "unrecognized_name",
  };
  return alerts[code] ?? `alert_${code}`;
}

export function parseTlsRecordResponse(recordBuffer: Buffer): PqKeyShareInfo {
  if (recordBuffer.length < 5) {
    return {
      recordType: "Unknown",
      negotiatedVersion: null,
      cipherSuite: null,
      selectedGroupHex: null,
      selectedGroupName: null,
      hybridPqSupported: false,
      pqDraft: false,
      keyShareLength: null,
    };
  }

  const contentType = recordBuffer[0];
  const recordLen = recordBuffer.readUInt16BE(3);
  const payload = recordBuffer.subarray(5, 5 + recordLen);

  if (contentType === 0x15) {
    const desc = payload.length >= 2 ? formatAlertDescription(payload[1]) : "alert";
    return {
      recordType: "Alert",
      negotiatedVersion: null,
      cipherSuite: null,
      selectedGroupHex: null,
      selectedGroupName: null,
      hybridPqSupported: false,
      pqDraft: false,
      keyShareLength: null,
      alertDescription: desc,
    };
  }

  if (contentType !== 0x16 || payload.length < 4 || payload[0] !== 0x02) {
    return {
      recordType: "Unknown",
      negotiatedVersion: null,
      cipherSuite: null,
      selectedGroupHex: null,
      selectedGroupName: null,
      hybridPqSupported: false,
      pqDraft: false,
      keyShareLength: null,
    };
  }

  const handshakeLen = payload.readUIntBE(1, 3);
  const body = payload.subarray(4, 4 + handshakeLen);
  if (body.length < 38) {
    return {
      recordType: "Unknown",
      negotiatedVersion: null,
      cipherSuite: null,
      selectedGroupHex: null,
      selectedGroupName: null,
      hybridPqSupported: false,
      pqDraft: false,
      keyShareLength: null,
    };
  }

  const legacyVersion = body.readUInt16BE(0);
  const serverRandom = body.subarray(2, 34);
  const isHelloRetry = serverRandom.equals(HELLO_RETRY_REQUEST_RANDOM);

  let offset = 34;
  const sessionIdLen = body[offset];
  offset += 1 + sessionIdLen;
  if (offset + 3 > body.length) {
    return {
      recordType: isHelloRetry ? "HelloRetryRequest" : "ServerHello",
      negotiatedVersion: formatTlsVersion(legacyVersion),
      cipherSuite: null,
      selectedGroupHex: null,
      selectedGroupName: null,
      hybridPqSupported: false,
      pqDraft: false,
      keyShareLength: null,
    };
  }

  const cipherSuite = formatCipherSuite(body.readUInt16BE(offset));
  offset += 3; // cipherSuite (2) + compressionMethod (1)

  let negotiatedVersion = formatTlsVersion(legacyVersion);
  let selectedGroup: number | null = null;
  let keyShareLength: number | null = null;

  if (offset + 2 <= body.length) {
    const extTotalLen = body.readUInt16BE(offset);
    offset += 2;
    const extEnd = Math.min(body.length, offset + extTotalLen);
    while (offset + 4 <= extEnd) {
      const extType = body.readUInt16BE(offset);
      const extLen = body.readUInt16BE(offset + 2);
      offset += 4;
      const extData = body.subarray(offset, Math.min(extEnd, offset + extLen));
      offset += extLen;

      if (extType === 0x002b && extData.length >= 2) {
        negotiatedVersion = formatTlsVersion(extData.readUInt16BE(0));
      } else if (extType === 0x0033 && extData.length >= 2) {
        selectedGroup = extData.readUInt16BE(0);
        if (!isHelloRetry && extData.length >= 4) {
          keyShareLength = extData.readUInt16BE(2);
        }
      }
    }
  }

  const groupMeta =
    selectedGroup !== null ? mapGroupMetadata(selectedGroup) : null;
  const isTls13 = negotiatedVersion === "TLSv1.3";

  return {
    recordType: isHelloRetry ? "HelloRetryRequest" : "ServerHello",
    negotiatedVersion,
    cipherSuite,
    selectedGroupHex:
      selectedGroup !== null
        ? `0x${selectedGroup.toString(16).padStart(4, "0")}`
        : null,
    selectedGroupName: groupMeta?.name ?? null,
    hybridPqSupported: Boolean(isTls13 && groupMeta?.hybridPqSupported),
    pqDraft: Boolean(isTls13 && groupMeta?.pqDraft),
    keyShareLength,
  };
}

function formatX509Name(nameObj: unknown): string | null {
  if (!nameObj || typeof nameObj !== "object") return null;
  const record = nameObj as Record<string, string | string[] | undefined>;
  const cn = record.CN;
  if (typeof cn === "string" && cn) return cn;
  const org = record.O;
  if (typeof org === "string" && org) return org;
  const keys = Object.keys(record);
  if (keys.length === 0) return null;
  const first = record[keys[0]];
  return typeof first === "string" ? first : null;
}

async function inspectStandardTls(
  target: ValidatedTarget,
): Promise<TlsConnectionInfo> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const servername =
      net.isIP(target.hostname.replace(/^\[|\]$/g, "")) === 0
        ? target.hostname
        : undefined;
    const socket = tls.connect({
      host: target.resolvedIp,
      port: target.port,
      ...(servername ? { servername } : {}),
      rejectUnauthorized: false,
      timeout: SOCKET_TIMEOUT_MS,
    });

    const finishError = (message: string) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      reject(new TlsProbeError(502, "UNREACHABLE", message));
    };

    socket.once("secureConnect", () => {
      if (settled) return;
      settled = true;
      const protocol = socket.getProtocol() ?? null;
      const cipher = socket.getCipher();
      const cert = socket.getPeerCertificate(false);
      let certificate: TlsConnectionInfo["certificate"] = null;
      if (cert && Object.keys(cert).length > 0) {
        const validToMs = cert.valid_to ? Date.parse(cert.valid_to) : NaN;
        const daysRemaining = Number.isFinite(validToMs)
          ? Math.floor((validToMs - Date.now()) / 86_400_000)
          : null;
        certificate = {
          subject: formatX509Name(cert.subject),
          issuer: formatX509Name(cert.issuer),
          validFrom: cert.valid_from ?? null,
          validTo: cert.valid_to ?? null,
          daysRemaining,
          fingerprint256: cert.fingerprint256 ?? null,
        };
      }

      const result: TlsConnectionInfo = {
        protocol,
        cipherName: cipher?.name ?? null,
        cipherVersion: cipher?.version ?? null,
        authorized: socket.authorized,
        authorizationError: socket.authorizationError
          ? String(socket.authorizationError)
          : null,
        certificate,
      };
      socket.end();
      resolve(result);
    });

    socket.once("timeout", () =>
      finishError(`TLS connection to ${target.hostname} timed out.`),
    );
    socket.once("error", (err) =>
      finishError(
        `TLS connection to ${target.hostname} failed: ${err.message}`,
      ),
    );
  });
}

async function probeRawHybridPq(
  target: ValidatedTarget,
): Promise<PqKeyShareInfo> {
  const clientHello = buildTls13ClientHello(target.hostname);

  return new Promise((resolve, reject) => {
    let settled = false;
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    const socket = net.createConnection({
      host: target.resolvedIp,
      port: target.port,
    });
    socket.setTimeout(SOCKET_TIMEOUT_MS);

    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      reject(new TlsProbeError(502, "UNREACHABLE", message));
    };

    const done = (info: PqKeyShareInfo) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(info);
    };

    socket.once("connect", () => {
      socket.write(clientHello);
    });

    socket.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
      totalBytes += chunk.length;
      if (totalBytes > 65536) {
        fail("Server response exceeded the 64 KB TLS record limit.");
        return;
      }
      const combined = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks);
      if (combined.length < 5) return;

      const contentType = combined[0];
      const recordLen = combined.readUInt16BE(3);
      if (combined.length < 5 + recordLen) return;

      if (contentType === 0x16 || contentType === 0x15) {
        done(parseTlsRecordResponse(combined.subarray(0, 5 + recordLen)));
      } else {
        done(parseTlsRecordResponse(combined.subarray(0, 5 + recordLen)));
      }
    });

    socket.once("end", () => {
      if (settled) return;
      const combined = chunks.length === 0 ? Buffer.alloc(0) : Buffer.concat(chunks);
      if (combined.length >= 5) {
        done(parseTlsRecordResponse(combined));
      } else {
        fail(`Server ${target.hostname} closed the TCP socket before ServerHello.`);
      }
    });

    socket.once("timeout", () =>
      fail(`Hybrid PQ TLS probe to ${target.hostname} timed out.`),
    );
    socket.once("error", (err) =>
      fail(`Hybrid PQ TLS probe to ${target.hostname} failed: ${err.message}`),
    );
  });
}

async function probePinnedHttpHead(
  target: ValidatedTarget,
): Promise<HttpHeadInfo> {
  return new Promise((resolve) => {
    let settled = false;
    const servername =
      net.isIP(target.hostname.replace(/^\[|\]$/g, "")) === 0
        ? target.hostname
        : undefined;
    const req = https.request(
      {
        host: target.resolvedIp,
        port: target.port,
        ...(servername ? { servername } : {}),
        method: "HEAD",
        path: target.path,
        headers: {
          Host: target.hostHeader,
          "User-Agent": "Nen-Readiness-Scanner/1.0",
        },
        timeout: HEAD_TIMEOUT_MS,
        rejectUnauthorized: false,
      },
      (res) => {
        if (settled) return;
        settled = true;
        const nenHeaders: Record<string, string> = {};
        for (const [key, val] of Object.entries(res.headers)) {
          const lower = key.toLowerCase();
          if (lower.startsWith("x-nen-") && val !== undefined) {
            nenHeaders[lower] = Array.isArray(val) ? val.join(", ") : String(val);
          }
        }
        const readHeader = (name: string): string | null => {
          const raw = res.headers[name];
          if (!raw) return null;
          return Array.isArray(raw) ? raw.join(", ") : String(raw);
        };
        res.resume();
        resolve({
          reachable: true,
          statusCode: res.statusCode ?? null,
          server: readHeader("server"),
          cfRay: readHeader("cf-ray"),
          via: readHeader("via"),
          nenHeaders,
          nenEndpointDetected: Object.keys(nenHeaders).length > 0,
          error: null,
        });
      },
    );

    req.once("timeout", () => {
      if (settled) return;
      settled = true;
      req.destroy();
      resolve({
        reachable: false,
        statusCode: null,
        server: null,
        cfRay: null,
        via: null,
        nenHeaders: {},
        nenEndpointDetected: false,
        error: "HTTP HEAD request timed out.",
      });
    });

    req.once("error", (err) => {
      if (settled) return;
      settled = true;
      resolve({
        reachable: false,
        statusCode: null,
        server: null,
        cfRay: null,
        via: null,
        nenHeaders: {},
        nenEndpointDetected: false,
        error: err.message,
      });
    });

    req.end();
  });
}

export async function probeTlsTarget(rawUrl: string): Promise<TlsProbeResult> {
  const target = await validateAndResolveTarget(rawUrl);
  const [tlsInfo, pqProbe, httpInfo] = await Promise.all([
    inspectStandardTls(target),
    probeRawHybridPq(target),
    probePinnedHttpHead(target),
  ]);

  return {
    targetUrl: target.url,
    hostname: target.hostname,
    port: target.port,
    resolvedIp: target.resolvedIp,
    tls: tlsInfo,
    pqProbe,
    http: httpInfo,
    probedAt: new Date().toISOString(),
  };
}

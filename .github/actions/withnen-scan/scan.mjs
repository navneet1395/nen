#!/usr/bin/env node
/**
 * withnen-scan — PQC & TLS-Termination Exposure Checker
 * Node built-ins only (zero external dependencies).
 */
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import https from 'node:https';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
import { fileURLToPath } from 'node:url';

const MAX_TEXT_BYTES = 262144; // 256 KB
const TLS_SOCKET_TIMEOUT_MS = 6000;
const HTTP_TIMEOUT_MS = 4000;
const HRR_RANDOM_HEX = 'cf21ad74e59a6111be1d8c021e65b891c2a211167abb8c5e079e09e2c8a8339c';

const SENSITIVE_CATEGORIES = {
  auth: [
    'password', 'passwd', 'pwd', 'secret', 'token', 'access_token', 'refresh_token',
    'id_token', 'api_key', 'apikey', 'authorization', 'auth', 'bearer', 'jwt',
    'session_id', 'cookie', 'private_key', 'client_secret', 'otp', 'pin',
  ],
  pii_phi: [
    'ssn', 'social_security', 'dob', 'date_of_birth', 'birth_date', 'email',
    'phone', 'mobile', 'address', 'street', 'zip', 'postal', 'passport',
    'driver_license', 'national_id', 'patient', 'diagnosis', 'mrn',
    'medical_record', 'prescription', 'insurance_id', 'hipaa', 'phi', 'pii',
    'full_name', 'first_name', 'last_name',
  ],
  pci: [
    'card_number', 'pan', 'cc_number', 'credit_card', 'cvv', 'cvc', 'csc',
    'expiry', 'exp_month', 'exp_year', 'iban', 'routing_number', 'account_number',
    'bank_account', 'swift', 'bic', 'cardholder',
  ],
  ai_prompt: [
    'prompt', 'messages', 'system_prompt', 'system', 'completion', 'completions',
    'response_text', 'embedding', 'embeddings', 'context', 'rag_context',
    'model_input', 'user_input', 'transcript', 'chat_history', 'tool_calls',
  ],
};

// ---------------------------------------------------------------------------
// CLI & Environment Parsing
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const opts = {
    url: process.env.INPUT_URL || '',
    specFile: process.env.INPUT_SPEC_FILE || '',
    logFile: process.env.INPUT_LOG_FILE || '',
    cbomOutput: process.env.INPUT_CBOM_OUTPUT || 'withnen-cbom.json',
    failBelowScore: Number.parseInt(process.env.INPUT_FAIL_BELOW_SCORE || '0', 10),
    json: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--url' && argv[i + 1] !== undefined) opts.url = argv[++i];
    else if (arg === '--spec-file' && argv[i + 1] !== undefined) opts.specFile = argv[++i];
    else if (arg === '--log-file' && argv[i + 1] !== undefined) opts.logFile = argv[++i];
    else if (arg === '--cbom-output' && argv[i + 1] !== undefined) opts.cbomOutput = argv[++i];
    else if (arg === '--fail-below-score' && argv[i + 1] !== undefined) {
      opts.failBelowScore = Number.parseInt(argv[++i], 10);
    } else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: scan.mjs [--url <https://...>] [--spec-file <path>] [--log-file <path>] ' +
          '[--cbom-output <path>] [--fail-below-score <0..100>] [--json]',
      );
      process.exit(0);
    }
  }

  if (Number.isNaN(opts.failBelowScore) || opts.failBelowScore < 0 || opts.failBelowScore > 100) {
    throw new Error('fail-below-score must be an integer between 0 and 100.');
  }

  opts.url = opts.url.trim();
  opts.specFile = opts.specFile.trim();
  opts.logFile = opts.logFile.trim();
  opts.cbomOutput = opts.cbomOutput.trim() || 'withnen-cbom.json';
  return opts;
}

// ---------------------------------------------------------------------------
// SSRF CIDR Guard & Target Validation
// ---------------------------------------------------------------------------

function ipv4ToInt(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    num = (num * 256) + n;
  }
  return num >>> 0;
}

const BLOCKED_IPV4_CIDRS = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
].map(([addr, prefix]) => ({
  base: ipv4ToInt(addr),
  mask: prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0,
}));

function isBlockedIpv4(ip) {
  const num = ipv4ToInt(ip);
  if (num === null) return true;
  return BLOCKED_IPV4_CIDRS.some(({ base, mask }) => (num & mask) === (base & mask));
}

function parseIpv6ToBigInt(rawIp) {
  const zoneIdx = rawIp.indexOf('%');
  if (zoneIdx !== -1) return null; // Reject zone IDs
  const lower = rawIp.toLowerCase();
  const doubleColonParts = lower.split('::');
  if (doubleColonParts.length > 2) return null;

  const parseSegmentList = (segStr) => {
    if (!segStr) return [];
    const tokens = segStr.split(':');
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes('.')) {
        if (i !== tokens.length - 1) return null;
        const v4 = ipv4ToInt(tok);
        if (v4 === null) return null;
        out.push((v4 >>> 16) & 0xffff, v4 & 0xffff);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        out.push(Number.parseInt(tok, 16));
      }
    }
    return out;
  };

  let groups;
  if (doubleColonParts.length === 2) {
    const left = parseSegmentList(doubleColonParts[0]);
    const right = parseSegmentList(doubleColonParts[1]);
    if (!left || !right) return null;
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    groups = [...left, ...new Array(missing).fill(0), ...right];
  } else {
    groups = parseSegmentList(lower);
    if (!groups || groups.length !== 8) return null;
  }

  let val = 0n;
  for (const g of groups) {
    val = (val << 16n) | BigInt(g);
  }
  return val;
}

function isBlockedIpv6(ip) {
  const val = parseIpv6ToBigInt(ip);
  if (val === null) return true;

  // ::/128 (unspecified) and ::1/128 (loopback)
  if (val === 0n || val === 1n) return true;

  // fc00::/7 (unique local)
  if ((val >> 121n) === 0x7en) return true;

  // fe80::/10 (link-local)
  if ((val >> 118n) === 0x3fan) return true;

  // ff00::/8 (multicast)
  if ((val >> 120n) === 0xffn) return true;

  // 64:ff9b::/96 (NAT64)
  if ((val >> 32n) === 0x0064ff9b0000000000000000n) return true;

  // ::ffff:0:0/96 (IPv4-mapped IPv6, dotted or hex e.g. ::ffff:7f00:1)
  if ((val >> 32n) === 0xffffn) {
    const v4Int = Number(val & 0xffffffffn) >>> 0;
    const v4Str = [
      (v4Int >>> 24) & 0xff,
      (v4Int >>> 16) & 0xff,
      (v4Int >>> 8) & 0xff,
      v4Int & 0xff,
    ].join('.');
    return isBlockedIpv4(v4Str);
  }

  // ::/96 (deprecated IPv4-compatible IPv6)
  if ((val >> 32n) === 0n) {
    const v4Int = Number(val & 0xffffffffn) >>> 0;
    const v4Str = [
      (v4Int >>> 24) & 0xff,
      (v4Int >>> 16) & 0xff,
      (v4Int >>> 8) & 0xff,
      v4Int & 0xff,
    ].join('.');
    return isBlockedIpv4(v4Str);
  }

  return false;
}

export function isBlockedIp(ip) {
  const family = net.isIP(ip);
  if (family === 4) return isBlockedIpv4(ip);
  if (family === 6) return isBlockedIpv6(ip);
  return true;
}

export async function validateAndResolveTarget(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid target URL: ${rawUrl}`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Target URL must use https://.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Target URL must not contain credentials.');
  }
  if (!parsed.hostname) {
    throw new Error('Target URL must include a hostname.');
  }
  const port = parsed.port ? Number.parseInt(parsed.port, 10) : 443;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Target URL port must be between 1 and 65535.');
  }

  const hostBare = parsed.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(hostBare) !== 0) {
    if (isBlockedIp(hostBare)) {
      throw new Error(`Blocked target IP address: ${hostBare}`);
    }
    return { url: parsed, hostname: hostBare, port, resolvedIp: hostBare };
  }

  const records = await dns.lookup(hostBare, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error(`DNS lookup returned no addresses for ${hostBare}.`);
  }
  for (const rec of records) {
    if (isBlockedIp(rec.address)) {
      throw new Error(`Target resolves to a blocked IP address: ${rec.address}`);
    }
  }

  return {
    url: parsed,
    hostname: hostBare,
    port,
    resolvedIp: records[0].address,
  };
}

// ---------------------------------------------------------------------------
// FIPS 203 ByteEncode_12 & Raw TLS 1.3 ClientHello Probe
// ---------------------------------------------------------------------------

export function buildX25519Mlkem768KeyShare() {
  // Bytes 0..1151: 768 12-bit integers each strictly < 3329 packed per FIPS 203 Section 7.2 ByteEncode_12
  const ek = Buffer.alloc(1152);
  for (let i = 0; i < 384; i++) {
    const a = crypto.randomInt(0, 3329);
    const b = crypto.randomInt(0, 3329);
    const offset = i * 3;
    ek[offset] = a & 0xff;
    ek[offset + 1] = ((a >> 8) & 0x0f) | ((b & 0x0f) << 4);
    ek[offset + 2] = (b >> 4) & 0xff;
  }

  // Bytes 1152..1183: 32 random bytes (rho)
  const rho = crypto.randomBytes(32);

  // Bytes 1184..1215: 32-byte raw X25519 public key
  const { publicKey } = crypto.generateKeyPairSync('x25519');
  const spki = publicKey.export({ type: 'spki', format: 'der' });
  const x25519Raw = spki.subarray(spki.length - 32);

  return Buffer.concat([ek, rho, x25519Raw]);
}

function buildX25519PublicKey() {
  const { publicKey } = crypto.generateKeyPairSync('x25519');
  const spki = publicKey.export({ type: 'spki', format: 'der' });
  return spki.subarray(spki.length - 32);
}

function u16(n) {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(n, 0);
  return b;
}

function u24(n) {
  const b = Buffer.alloc(3);
  b.writeUIntBE(n, 0, 3);
  return b;
}

function ext(type, payload) {
  return Buffer.concat([u16(type), u16(payload.length), payload]);
}

export function buildTls13PqClientHello(hostname) {
  const mlkemShare = buildX25519Mlkem768KeyShare();
  const x25519Share = buildX25519PublicKey();

  const extensions = [];

  // 0x0000 server_name (only for non-IP hostnames per RFC 6066)
  if (hostname && net.isIP(hostname) === 0) {
    const hostBytes = Buffer.from(hostname, 'utf8');
    const sniEntry = Buffer.concat([Buffer.from([0x00]), u16(hostBytes.length), hostBytes]);
    extensions.push(ext(0x0000, Buffer.concat([u16(sniEntry.length), sniEntry])));
  }

  // 0x002b supported_versions: [TLS 1.3 (0x0304)]
  extensions.push(ext(0x002b, Buffer.from([0x02, 0x03, 0x04])));

  // 0x000d signature_algorithms: 0x0403, 0x0804, 0x0807, 0x0401
  extensions.push(
    ext(0x000d, Buffer.from([0x00, 0x08, 0x04, 0x03, 0x08, 0x04, 0x08, 0x07, 0x04, 0x01])),
  );

  // 0x000a supported_groups: 0x11ec, 0x6399, 0x001d, 0x0017
  extensions.push(
    ext(0x000a, Buffer.from([0x00, 0x08, 0x11, 0xec, 0x63, 0x99, 0x00, 0x1d, 0x00, 0x17])),
  );

  // 0x0033 key_share: [0x11ec (1216 bytes), 0x001d (32 bytes)]
  const keyShareEntries = Buffer.concat([
    u16(0x11ec),
    u16(mlkemShare.length),
    mlkemShare,
    u16(0x001d),
    u16(x25519Share.length),
    x25519Share,
  ]);
  extensions.push(ext(0x0033, Buffer.concat([u16(keyShareEntries.length), keyShareEntries])));

  const extensionsBlock = Buffer.concat(extensions);

  const cipherSuites = Buffer.from([
    0x00, 0x0a,
    0x13, 0x01,
    0x13, 0x02,
    0x13, 0x03,
    0xc0, 0x2f,
    0xc0, 0x2b,
  ]);

  const body = Buffer.concat([
    Buffer.from([0x03, 0x03]), // legacy_version TLS 1.2
    crypto.randomBytes(32), // random
    Buffer.from([0x20]), // legacy_session_id len = 32
    crypto.randomBytes(32),
    cipherSuites,
    Buffer.from([0x01, 0x00]), // legacy_compression_methods: null
    u16(extensionsBlock.length),
    extensionsBlock,
  ]);

  const handshake = Buffer.concat([Buffer.from([0x01]), u24(body.length), body]);
  return Buffer.concat([Buffer.from([0x16, 0x03, 0x01]), u16(handshake.length), handshake]);
}

function mapGroupName(groupId) {
  switch (groupId) {
    case 0x11ec:
      return { name: 'X25519MLKEM768', hybridPqSupported: true, draft: false };
    case 0x6399:
      return { name: 'X25519Kyber768Draft00', hybridPqSupported: true, draft: true };
    case 0x001d:
      return { name: 'x25519', hybridPqSupported: false, draft: false };
    case 0x0017:
      return { name: 'secp256r1', hybridPqSupported: false, draft: false };
    case 0x0018:
      return { name: 'secp384r1', hybridPqSupported: false, draft: false };
    case 0x0019:
      return { name: 'secp521r1', hybridPqSupported: false, draft: false };
    default:
      return {
        name: `0x${groupId.toString(16).padStart(4, '0')}`,
        hybridPqSupported: false,
        draft: false,
      };
  }
}

export function parseServerHelloRecord(handshakePayload) {
  if (handshakePayload.length < 4) {
    throw new Error('Truncated TLS handshake message.');
  }
  const msgType = handshakePayload[0];
  const msgLen = handshakePayload.readUIntBE(1, 3);
  if (handshakePayload.length < 4 + msgLen) {
    throw new Error('Incomplete TLS handshake message.');
  }
  if (msgType !== 0x02) {
    throw new Error(`Expected ServerHello (0x02), received 0x${msgType.toString(16)}.`);
  }

  let offset = 4;
  const bodyEnd = 4 + msgLen;
  if (offset + 2 + 32 + 1 > bodyEnd) throw new Error('Malformed ServerHello.');

  const legacyVersion = handshakePayload.readUInt16BE(offset);
  offset += 2;

  const serverRandom = handshakePayload.subarray(offset, offset + 32);
  offset += 32;
  const isHelloRetryRequest = serverRandom.toString('hex') === HRR_RANDOM_HEX;

  const sessionIdLen = handshakePayload[offset];
  offset += 1 + sessionIdLen;
  if (offset + 3 > bodyEnd) throw new Error('Malformed ServerHello session ID.');

  const cipherSuite = handshakePayload.readUInt16BE(offset);
  offset += 2;
  offset += 1; // compression_method

  let selectedVersion = legacyVersion;
  let selectedGroupId = null;

  if (offset + 2 <= bodyEnd) {
    const extTotalLen = handshakePayload.readUInt16BE(offset);
    offset += 2;
    const extEnd = Math.min(bodyEnd, offset + extTotalLen);
    while (offset + 4 <= extEnd) {
      const extType = handshakePayload.readUInt16BE(offset);
      const extLen = handshakePayload.readUInt16BE(offset + 2);
      offset += 4;
      if (offset + extLen > extEnd) break;
      const extData = handshakePayload.subarray(offset, offset + extLen);

      if (extType === 0x002b && extLen >= 2) {
        selectedVersion = extData.readUInt16BE(0);
      } else if (extType === 0x0033) {
        if (isHelloRetryRequest && extLen >= 2) {
          selectedGroupId = extData.readUInt16BE(0);
        } else if (!isHelloRetryRequest && extLen >= 4) {
          selectedGroupId = extData.readUInt16BE(0);
        }
      }
      offset += extLen;
    }
  }

  const groupInfo =
    selectedGroupId !== null
      ? mapGroupName(selectedGroupId)
      : { name: null, hybridPqSupported: false, draft: false };

  return {
    isHelloRetryRequest,
    tls13: selectedVersion === 0x0304,
    cipherSuite: `0x${cipherSuite.toString(16).padStart(4, '0')}`,
    selectedGroupId: selectedGroupId !== null ? `0x${selectedGroupId.toString(16).padStart(4, '0')}` : null,
    selectedGroupName: groupInfo.name,
    hybridPqSupported: selectedVersion === 0x0304 && groupInfo.hybridPqSupported,
    draft: groupInfo.draft,
  };
}

function probeRawTls13Pq(resolvedIp, port, hostname) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: resolvedIp, port });
    let settled = false;
    let tcpBuffer = Buffer.alloc(0);
    let handshakeBuf = Buffer.alloc(0);

    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      fn(val);
    };

    socket.setTimeout(TLS_SOCKET_TIMEOUT_MS);
    socket.on('timeout', () => finish(reject, new Error('Raw TLS 1.3 probe timed out.')));
    socket.on('error', (err) => finish(reject, err));
    socket.on('close', () => {
      if (!settled) {
        finish(reject, new Error('Connection closed before ServerHello arrived.'));
      }
    });

    socket.on('connect', () => {
      const hello = buildTls13PqClientHello(hostname);
      socket.write(hello);
    });

    socket.on('data', (chunk) => {
      tcpBuffer = Buffer.concat([tcpBuffer, chunk]);
      while (tcpBuffer.length >= 5) {
        const recordType = tcpBuffer[0];
        const recordLen = tcpBuffer.readUInt16BE(3);
        if (tcpBuffer.length < 5 + recordLen) break;

        const recordPayload = tcpBuffer.subarray(5, 5 + recordLen);
        tcpBuffer = tcpBuffer.subarray(5 + recordLen);

        if (recordType === 0x15) {
          const level = recordPayload[0] ?? 0;
          const desc = recordPayload[1] ?? 0;
          finish(resolve, {
            isHelloRetryRequest: false,
            tls13: false,
            cipherSuite: null,
            selectedGroupId: null,
            selectedGroupName: null,
            hybridPqSupported: false,
            draft: false,
            alert: { level, description: desc },
          });
          return;
        }

        if (recordType === 0x16) {
          handshakeBuf = Buffer.concat([handshakeBuf, recordPayload]);
          if (handshakeBuf.length >= 4) {
            const msgLen = handshakeBuf.readUIntBE(1, 3);
            if (handshakeBuf.length >= 4 + msgLen) {
              try {
                const parsed = parseServerHelloRecord(handshakeBuf);
                finish(resolve, parsed);
              } catch (err) {
                finish(reject, err);
              }
              return;
            }
          }
        }
      }
    });
  });
}

function probeNodeTls(resolvedIp, port, hostname) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({
      host: resolvedIp,
      port,
      servername: net.isIP(hostname) === 0 ? hostname : undefined,
      rejectUnauthorized: false,
      timeout: TLS_SOCKET_TIMEOUT_MS,
    });

    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      fn(val);
    };

    socket.on('timeout', () => finish(reject, new Error('TLS connect timed out.')));
    socket.on('error', (err) => finish(reject, err));
    socket.on('secureConnect', () => {
      const protocol = socket.getProtocol() || null;
      const cipher = socket.getCipher() || null;
      const cert = socket.getPeerCertificate(false);
      finish(resolve, {
        protocol,
        cipher: cipher ? { name: cipher.name, version: cipher.version } : null,
        authorized: socket.authorized,
        authorizationError: socket.authorizationError ? String(socket.authorizationError) : null,
        certificate: cert && Object.keys(cert).length > 0
          ? {
              subject: cert.subject?.CN || null,
              issuer: cert.issuer?.CN || cert.issuer?.O || null,
              validTo: cert.valid_to || null,
            }
          : null,
      });
    });
  });
}

function probeIpPinnedHead(resolvedIp, port, hostname, urlObj) {
  return new Promise((resolve) => {
    const reqPath = `${urlObj.pathname || '/'}${urlObj.search || ''}`;
    const req = https.request(
      {
        host: resolvedIp,
        port,
        servername: net.isIP(hostname) === 0 ? hostname : undefined,
        method: 'HEAD',
        path: reqPath,
        headers: { Host: urlObj.host, 'User-Agent': 'withnen-scan/1.0' },
        timeout: HTTP_TIMEOUT_MS,
        rejectUnauthorized: false,
      },
      (res) => {
        res.resume();
        const nenHeaders = {};
        for (const [k, v] of Object.entries(res.headers)) {
          if (k.toLowerCase().startsWith('x-nen-')) {
            nenHeaders[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v);
          }
        }
        resolve({
          statusCode: res.statusCode ?? null,
          server: res.headers.server ? String(res.headers.server) : null,
          cfRay: res.headers['cf-ray'] ? String(res.headers['cf-ray']) : null,
          via: res.headers.via ? String(res.headers.via) : null,
          nenHeaders,
          nenDetected: Object.keys(nenHeaders).length > 0,
        });
      },
    );

    req.on('timeout', () => {
      req.destroy();
      resolve({ statusCode: null, server: null, cfRay: null, via: null, nenHeaders: {}, nenDetected: false });
    });
    req.on('error', () => {
      resolve({ statusCode: null, server: null, cfRay: null, via: null, nenHeaders: {}, nenDetected: false });
    });
    req.end();
  });
}

export async function probeTlsTarget(rawUrl) {
  const target = await validateAndResolveTarget(rawUrl);
  const [tlsInfo, pqProbe, httpHead] = await Promise.all([
    probeNodeTls(target.resolvedIp, target.port, target.hostname),
    probeRawTls13Pq(target.resolvedIp, target.port, target.hostname).catch((err) => ({
      isHelloRetryRequest: false,
      tls13: false,
      cipherSuite: null,
      selectedGroupId: null,
      selectedGroupName: null,
      hybridPqSupported: false,
      draft: false,
      error: err.message,
    })),
    probeIpPinnedHead(target.resolvedIp, target.port, target.hostname, target.url),
  ]);

  return {
    target: target.url.origin,
    hostname: target.hostname,
    port: target.port,
    resolvedIp: target.resolvedIp,
    protocol: tlsInfo.protocol,
    cipher: tlsInfo.cipher,
    authorized: tlsInfo.authorized,
    authorizationError: tlsInfo.authorizationError,
    certificate: tlsInfo.certificate,
    pqProbe,
    httpHead,
  };
}

// ---------------------------------------------------------------------------
// YAML & OpenAPI Parser (Zero Dependencies)
// ---------------------------------------------------------------------------

function stripYamlComment(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" && !inDouble) {
      if (line[i + 1] === "'") {
        i++;
        continue;
      }
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle) {
      if (line[i - 1] === '\\') continue;
      inDouble = !inDouble;
    } else if (ch === '#' && !inSingle && !inDouble) {
      if (i === 0 || /\s/.test(line[i - 1])) {
        return line.slice(0, i);
      }
    }
  }
  return line;
}

function splitFlowItems(inner) {
  const items = [];
  let cur = '';
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      cur += ch;
    } else if (ch === '"' && !inSingle) {
      if (inner[i - 1] !== '\\') inDouble = !inDouble;
      cur += ch;
    } else if (!inSingle && !inDouble) {
      if (ch === '{' || ch === '[') depth++;
      else if (ch === '}' || ch === ']') {
        depth--;
        if (depth < 0) throw new Error('Unexpected closing bracket in YAML flow collection.');
      } else if (ch === ',' && depth === 0) {
        if (cur.trim().length > 0) items.push(cur.trim());
        cur = '';
        continue;
      }
      cur += ch;
    } else {
      cur += ch;
    }
  }
  if (depth !== 0 || inSingle || inDouble) {
    throw new Error('Unclosed YAML flow collection or quote.');
  }
  if (cur.trim().length > 0) items.push(cur.trim());
  return items;
}

function findUnquotedColon(text) {
  let inSingle = false;
  let inDouble = false;
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "'" && !inDouble) {
      if (text[i + 1] === "'") {
        i++;
        continue;
      }
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle) {
      if (text[i - 1] !== '\\') inDouble = !inDouble;
    } else if (!inSingle && !inDouble) {
      if (ch === '{' || ch === '[') depth++;
      else if (ch === '}' || ch === ']') depth--;
      else if (ch === ':' && depth === 0 && (i + 1 === text.length || /\s/.test(text[i + 1]))) {
        return i;
      }
    }
  }
  return -1;
}

function parseScalar(raw) {
  const s = raw.trim();
  if (!s || s === 'null' || s === '~') return null;
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);

  if (s.startsWith('"')) {
    if (!s.endsWith('"') || s.length < 2) throw new Error(`Unclosed double-quoted YAML string: ${s}`);
    return JSON.parse(s);
  }
  if (s.startsWith("'")) {
    if (!s.endsWith("'") || s.length < 2) throw new Error(`Unclosed single-quoted YAML string: ${s}`);
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s.startsWith('{')) {
    if (!s.endsWith('}')) throw new Error(`Unclosed YAML flow mapping: ${s}`);
    const obj = {};
    const items = splitFlowItems(s.slice(1, -1));
    for (const item of items) {
      const idx = findUnquotedColon(item);
      if (idx === -1) throw new Error(`Invalid YAML flow mapping entry: ${item}`);
      const key = String(parseScalar(item.slice(0, idx)));
      const val = parseScalar(item.slice(idx + 1));
      obj[key] = val;
    }
    return obj;
  }
  if (s.startsWith('[')) {
    if (!s.endsWith(']')) throw new Error(`Unclosed YAML flow sequence: ${s}`);
    return splitFlowItems(s.slice(1, -1)).map((item) => parseScalar(item));
  }
  return s;
}

export function parseYamlSubset(text) {
  const rawLines = text.split(/\r?\n/);
  const lines = [];
  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    if (/^\t+/.test(raw)) {
      throw new Error(`YAML line ${i + 1} uses tabs for indentation.`);
    }
    const stripped = stripYamlComment(raw);
    const trimmed = stripped.trim();
    if (!trimmed || trimmed === '---' || trimmed === '...') continue;
    const indent = stripped.match(/^ */)[0].length;
    lines.push({ lineNo: i + 1, indent, text: trimmed, raw: stripped });
  }

  if (lines.length === 0) throw new Error('Empty YAML document.');
  let idx = 0;

  function parseBlockScalar(parentIndent, indicator) {
    const fold = indicator.startsWith('>');
    const buf = [];
    let scalarIndent = null;
    while (idx < lines.length) {
      const cur = lines[idx];
      if (cur.indent <= parentIndent) break;
      if (scalarIndent === null) scalarIndent = cur.indent;
      buf.push(cur.raw.slice(scalarIndent));
      idx++;
    }
    return fold ? buf.join(' ') : buf.join('\n');
  }

  function parseNode(expectedIndent) {
    if (idx >= lines.length) return null;
    const first = lines[idx];
    if (first.text.startsWith('- ') || first.text === '-') {
      return parseSeq(expectedIndent);
    }
    if (first.text.startsWith('{') || first.text.startsWith('[')) {
      idx++;
      return parseScalar(first.text);
    }
    const colon = findUnquotedColon(first.text);
    if (colon !== -1) {
      return parseMap(expectedIndent);
    }
    idx++;
    return parseScalar(first.text);
  }

  function parseSeq(seqIndent) {
    const arr = [];
    while (idx < lines.length) {
      const cur = lines[idx];
      if (cur.indent < seqIndent) break;
      if (cur.indent > seqIndent) {
        throw new Error(`Unexpected indentation on YAML line ${cur.lineNo}.`);
      }
      if (!cur.text.startsWith('- ') && cur.text !== '-') break;

      const rest = cur.text === '-' ? '' : cur.text.slice(2).trim();
      idx++;
      if (!rest) {
        if (idx < lines.length && lines[idx].indent > seqIndent) {
          arr.push(parseNode(lines[idx].indent));
        } else {
          arr.push(null);
        }
        continue;
      }

      const colon = findUnquotedColon(rest);
      if (colon !== -1 && !rest.startsWith('{') && !rest.startsWith('[')) {
        const key = String(parseScalar(rest.slice(0, colon)));
        const valStr = rest.slice(colon + 1).trim();
        const itemMap = {};
        if (!valStr) {
          if (idx < lines.length && lines[idx].indent > seqIndent + 2) {
            itemMap[key] = parseNode(lines[idx].indent);
          } else {
            itemMap[key] = null;
          }
        } else if (/^[|>][+-]?$/.test(valStr)) {
          itemMap[key] = parseBlockScalar(seqIndent + 2, valStr);
        } else {
          itemMap[key] = parseScalar(valStr);
        }
        if (idx < lines.length && lines[idx].indent >= seqIndent + 2) {
          const extra = parseMap(lines[idx].indent);
          Object.assign(itemMap, extra);
        }
        arr.push(itemMap);
      } else {
        arr.push(parseScalar(rest));
      }
    }
    return arr;
  }

  function parseMap(mapIndent) {
    const obj = {};
    while (idx < lines.length) {
      const cur = lines[idx];
      if (cur.indent < mapIndent) break;
      if (cur.indent > mapIndent) {
        throw new Error(`Unexpected indentation on YAML line ${cur.lineNo}.`);
      }
      if (cur.text.startsWith('- ') || cur.text === '-') break;

      const colon = findUnquotedColon(cur.text);
      if (colon === -1) {
        throw new Error(`Expected key: value on YAML line ${cur.lineNo}.`);
      }
      const key = String(parseScalar(cur.text.slice(0, colon)));
      const valStr = cur.text.slice(colon + 1).trim();
      idx++;

      if (!valStr) {
        if (idx < lines.length && lines[idx].indent > mapIndent) {
          obj[key] = parseNode(lines[idx].indent);
        } else {
          obj[key] = null;
        }
      } else if (/^[|>][+-]?$/.test(valStr)) {
        obj[key] = parseBlockScalar(mapIndent, valStr);
      } else {
        obj[key] = parseScalar(valStr);
      }
    }
    return obj;
  }

  return parseNode(lines[0].indent);
}

export function parseOpenApiSpec(specText) {
  if (Buffer.byteLength(specText, 'utf8') > MAX_TEXT_BYTES) {
    throw new Error('OpenAPI spec exceeds 262144 bytes.');
  }
  const trimmed = specText.trim();
  if (!trimmed) throw new Error('OpenAPI spec is empty.');

  let doc;
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      doc = JSON.parse(trimmed);
    } catch (err) {
      throw new Error(`Invalid OpenAPI JSON: ${err.message}`);
    }
  } else {
    doc = parseYamlSubset(trimmed);
  }

  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new Error('OpenAPI document must be an object.');
  }
  if (!doc.openapi && !doc.swagger) {
    throw new Error('OpenAPI document must define openapi or swagger version.');
  }
  return doc;
}

function classifyFieldName(fieldName) {
  const lower = String(fieldName).toLowerCase().replace(/[^a-z0-9_]/g, '_');
  for (const [category, tokens] of Object.entries(SENSITIVE_CATEGORIES)) {
    for (const token of tokens) {
      if (lower === token || lower.includes(token)) {
        return category;
      }
    }
  }
  return null;
}

function resolveRef(doc, refStr) {
  if (typeof refStr !== 'string' || !refStr.startsWith('#/')) return null;
  const parts = refStr.slice(2).split('/').map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'));
  let cur = doc;
  for (const part of parts) {
    if (!cur || typeof cur !== 'object' || !(part in cur)) return null;
    cur = cur[part];
  }
  return cur;
}

function collectSchemaFields(doc, schema, visitedRefs, outFields, depth = 0) {
  if (!schema || typeof schema !== 'object' || depth > 40) return;

  if (typeof schema.$ref === 'string') {
    if (visitedRefs.has(schema.$ref)) return;
    const nextVisited = new Set(visitedRefs);
    nextVisited.add(schema.$ref);
    const target = resolveRef(doc, schema.$ref);
    if (target) collectSchemaFields(doc, target, nextVisited, outFields, depth + 1);
    return;
  }

  for (const combiner of ['allOf', 'oneOf', 'anyOf']) {
    if (Array.isArray(schema[combiner])) {
      for (const sub of schema[combiner]) {
        collectSchemaFields(doc, sub, visitedRefs, outFields, depth + 1);
      }
    }
  }

  if (schema.properties && typeof schema.properties === 'object') {
    for (const [propName, propSchema] of Object.entries(schema.properties)) {
      const category = classifyFieldName(propName);
      if (category) outFields.push({ field: propName, category });
      collectSchemaFields(doc, propSchema, visitedRefs, outFields, depth + 1);
    }
  }

  if (schema.items) {
    collectSchemaFields(doc, schema.items, visitedRefs, outFields, depth + 1);
  }
  if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
    collectSchemaFields(doc, schema.additionalProperties, visitedRefs, outFields, depth + 1);
  }
}

export function analyzeOpenApiExposure(specText) {
  const doc = parseOpenApiSpec(specText);
  const paths = doc.paths && typeof doc.paths === 'object' ? doc.paths : {};
  const methods = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head'];
  const findings = [];

  for (const [routePath, pathItem] of Object.entries(paths)) {
    if (!pathItem || typeof pathItem !== 'object') continue;
    const pathParams = Array.isArray(pathItem.parameters) ? pathItem.parameters : [];

    for (const method of methods) {
      const op = pathItem[method];
      if (!op || typeof op !== 'object') continue;

      const fields = [];
      const allParams = [...pathParams, ...(Array.isArray(op.parameters) ? op.parameters : [])];
      for (const rawParam of allParams) {
        const param = rawParam?.$ref ? resolveRef(doc, rawParam.$ref) : rawParam;
        if (!param || typeof param !== 'object') continue;
        if (param.name) {
          const cat = classifyFieldName(param.name);
          if (cat) fields.push({ field: param.name, category: cat });
        }
        if (param.schema) {
          collectSchemaFields(doc, param.schema, new Set(), fields);
        }
      }

      const reqBody = op.requestBody?.$ref ? resolveRef(doc, op.requestBody.$ref) : op.requestBody;
      if (reqBody?.content && typeof reqBody.content === 'object') {
        for (const media of Object.values(reqBody.content)) {
          if (media?.schema) collectSchemaFields(doc, media.schema, new Set(), fields);
        }
      }

      if (op.responses && typeof op.responses === 'object') {
        for (const rawResp of Object.values(op.responses)) {
          const resp = rawResp?.$ref ? resolveRef(doc, rawResp.$ref) : rawResp;
          if (resp?.schema) collectSchemaFields(doc, resp.schema, new Set(), fields);
          if (resp?.content && typeof resp.content === 'object') {
            for (const media of Object.values(resp.content)) {
              if (media?.schema) collectSchemaFields(doc, media.schema, new Set(), fields);
            }
          }
        }
      }

      if (fields.length > 0) {
        const dedup = [];
        const seen = new Set();
        for (const f of fields) {
          const k = `${f.category}:${f.field}`;
          if (!seen.has(k)) {
            seen.add(k);
            dedup.push(f);
          }
        }
        findings.push({
          source: 'openapi',
          route: `${method.toUpperCase()} ${routePath}`,
          fields: dedup,
          categories: [...new Set(dedup.map((f) => f.category))],
        });
      }
    }
  }

  return findings;
}

export function redactValue(raw) {
  const s = String(raw || '').trim();
  if (s.length <= 2) return '***';
  return `${s.slice(0, 2)}***`;
}

export function analyzeLogExposure(logText) {
  if (Buffer.byteLength(logText, 'utf8') > MAX_TEXT_BYTES) {
    throw new Error('Log input exceeds 262144 bytes.');
  }
  const lines = logText.split(/\r?\n/);
  const findings = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const lineNo = i + 1;
    const matched = [];

    // 1. JSON log line
    const trimmed = line.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const obj = JSON.parse(trimmed);
        const walk = (node) => {
          if (!node || typeof node !== 'object') return;
          for (const [k, v] of Object.entries(node)) {
            const cat = classifyFieldName(k);
            if (cat && v !== null && v !== undefined && typeof v !== 'object') {
              matched.push({ field: k, category: cat, sample: redactValue(v) });
            } else if (typeof v === 'object') {
              walk(v);
            }
          }
        };
        walk(obj);
      } catch {
        // Fall through to regex matching
      }
    }

    // 2. key=value or key: value pairs
    const kvRegex = /\b([A-Za-z_][A-Za-z0-9_.-]{1,40})\s*[:=]\s*("([^"]*)"|'([^']*)'|([^\s,;]+))/g;
    let m;
    while ((m = kvRegex.exec(line)) !== null) {
      const key = m[1];
      const val = m[3] ?? m[4] ?? m[5] ?? '';
      const cat = classifyFieldName(key);
      if (cat && val) {
        matched.push({ field: key, category: cat, sample: redactValue(val) });
      }
    }

    // 3. Bearer / OpenAI / Stripe / JWT tokens
    const tokenPatterns = [
      { regex: /\bBearer\s+([A-Za-z0-9._-]{8,})/gi, field: 'bearer_token', category: 'auth' },
      { regex: /\b(sk-(?:proj-|live_|test_)?[A-Za-z0-9_-]{12,})\b/g, field: 'api_key', category: 'auth' },
      { regex: /\b(eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,})\b/g, field: 'jwt', category: 'auth' },
      { regex: /\b(\d{3}-\d{2}-\d{4})\b/g, field: 'ssn', category: 'pii_phi' },
    ];
    for (const pat of tokenPatterns) {
      let tm;
      while ((tm = pat.regex.exec(line)) !== null) {
        matched.push({ field: pat.field, category: pat.category, sample: redactValue(tm[1]) });
      }
    }

    if (matched.length > 0) {
      const seen = new Set();
      const dedup = matched.filter((item) => {
        const key = `${item.category}:${item.field}:${item.sample}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      findings.push({
        source: 'log',
        line: lineNo,
        fields: dedup,
        categories: [...new Set(dedup.map((f) => f.category))],
      });
    }
  }

  return findings;
}

// ---------------------------------------------------------------------------
// Readiness Score & CycloneDX 1.5 CBOM
// ---------------------------------------------------------------------------

export function computeReadinessScore(tlsResult, exposures) {
  let score = 100;
  const breakdown = [];

  if (tlsResult) {
    const isTls13 = tlsResult.protocol === 'TLSv1.3' || tlsResult.pqProbe?.tls13 === true;
    if (!isTls13) {
      score -= 35;
      breakdown.push({ reason: 'TLS version is below 1.3', delta: -35 });
    } else if (!tlsResult.pqProbe?.hybridPqSupported) {
      score -= 25;
      breakdown.push({ reason: 'TLS 1.3 edge does not negotiate hybrid PQ', delta: -25 });
    } else if (tlsResult.pqProbe?.draft) {
      score -= 10;
      breakdown.push({ reason: 'TLS 1.3 edge uses draft X25519Kyber768Draft00', delta: -10 });
    }

    if (!tlsResult.authorized) {
      score -= 15;
      breakdown.push({ reason: 'TLS certificate validation failed', delta: -15 });
    }

    if (!tlsResult.httpHead?.nenDetected) {
      score -= 20;
      breakdown.push({ reason: 'No application-layer Nen endpoint detected', delta: -20 });
    }
  }

  const uniqueCategories = new Set();
  for (const item of exposures) {
    for (const cat of item.categories || []) uniqueCategories.add(cat);
  }
  if (uniqueCategories.size > 0) {
    const catPenalty = Math.min(32, uniqueCategories.size * 8);
    score -= catPenalty;
    breakdown.push({
      reason: `Exposed sensitive categories (${[...uniqueCategories].join(', ')})`,
      delta: -catPenalty,
    });
  }

  if (exposures.length > 0) {
    const itemPenalty = Math.min(20, exposures.length * 2);
    score -= itemPenalty;
    breakdown.push({
      reason: `Exposed routes or log findings (${exposures.length})`,
      delta: -itemPenalty,
    });
  }

  const clamped = Math.max(0, Math.min(100, score));
  return {
    readinessScore: clamped,
    scoreBreakdown: breakdown,
    exposedCategories: [...uniqueCategories],
  };
}

export function buildCbomJson(scanResult) {
  const components = [];
  if (scanResult.tls) {
    components.push({
      type: 'cryptographic-asset',
      'bom-ref': 'tls-edge-transport',
      name: scanResult.tls.hostname,
      version: scanResult.tls.protocol || 'unknown',
      description: 'TLS transport edge observed by withnen-scan.',
      cryptoProperties: {
        assetType: 'protocol',
        protocolProperties: {
          type: 'tls',
          version: scanResult.tls.protocol || 'unknown',
          cipherSuites: scanResult.tls.cipher?.name ? [{ name: scanResult.tls.cipher.name }] : [],
        },
        algorithmProperties: {
          parameterSetIdentifier: scanResult.tls.pqProbe?.selectedGroupName || 'classical',
        },
      },
    });
  }

  for (const cat of scanResult.exposedCategories) {
    components.push({
      type: 'data',
      'bom-ref': `plaintext-exposure-${cat}`,
      name: `plaintext-${cat}`,
      description: `Sensitive category ${cat} exposed after TLS termination.`,
    });
  }

  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    serialNumber: `urn:uuid:${crypto.randomUUID()}`,
    version: 1,
    metadata: {
      timestamp: scanResult.scannedAt,
      tools: [
        {
          vendor: 'Nen',
          name: 'withnen-scan',
          version: '1.0.0',
        },
      ],
      component: {
        type: 'application',
        name: scanResult.tls?.hostname || scanResult.inputs.specFile || scanResult.inputs.logFile || 'api-target',
      },
    },
    components,
    properties: [
      { name: 'nen:readiness-score', value: String(scanResult.readinessScore) },
      { name: 'nen:hybrid-pq-supported', value: String(Boolean(scanResult.tls?.pqProbe?.hybridPqSupported)) },
      { name: 'nen:negotiated-group', value: String(scanResult.tls?.pqProbe?.selectedGroupName || 'none') },
      { name: 'nen:exposed-categories', value: scanResult.exposedCategories.join(',') || 'none' },
      { name: 'nen:finding-count', value: String(scanResult.exposures.length) },
    ],
  };
}

// ---------------------------------------------------------------------------
// GitHub Actions Output & Step Summary
// ---------------------------------------------------------------------------

function writeGithubOutput(key, value) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  const str = String(value);
  if (str.includes('\n')) {
    const delim = `NEN_${crypto.randomBytes(8).toString('hex')}`;
    fs.appendFileSync(outputPath, `${key}<<${delim}\n${str}\n${delim}\n`);
  } else {
    fs.appendFileSync(outputPath, `${key}=${str}\n`);
  }
}

function writeStepSummary(scanResult, cbomFile) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  const lines = [
    '## WithNen PQC & Exposure Scan',
    '',
    `- **Readiness score:** \`${scanResult.readinessScore}/100\``,
    `- **Hybrid PQ supported:** \`${Boolean(scanResult.tls?.pqProbe?.hybridPqSupported)}\``,
    `- **Negotiated group:** \`${scanResult.tls?.pqProbe?.selectedGroupName || 'none'}\``,
    `- **Exposed categories:** \`${scanResult.exposedCategories.join(', ') || 'none'}\``,
    `- **Findings:** \`${scanResult.exposures.length}\``,
    `- **CBOM file:** \`${cbomFile}\``,
    '',
  ];
  if (scanResult.scoreBreakdown.length > 0) {
    lines.push('### Score Breakdown', '');
    for (const item of scanResult.scoreBreakdown) {
      lines.push(`- ${item.reason}: \`${item.delta}\``);
    }
    lines.push('');
  }
  fs.appendFileSync(summaryPath, lines.join('\n'));
}

// ---------------------------------------------------------------------------
// Main Runner
// ---------------------------------------------------------------------------

export async function runScan(opts) {
  if (!opts.url && !opts.specFile && !opts.logFile) {
    throw new Error('Provide at least one input: url, spec-file, or log-file.');
  }

  let tlsResult = null;
  if (opts.url) {
    tlsResult = await probeTlsTarget(opts.url);
  }

  const exposures = [];
  if (opts.specFile) {
    const specText = fs.readFileSync(opts.specFile, 'utf8');
    exposures.push(...analyzeOpenApiExposure(specText));
  }
  if (opts.logFile) {
    const logText = fs.readFileSync(opts.logFile, 'utf8');
    exposures.push(...analyzeLogExposure(logText));
  }

  const { readinessScore, scoreBreakdown, exposedCategories } = computeReadinessScore(
    tlsResult,
    exposures,
  );

  const scanResult = {
    scannedAt: new Date().toISOString(),
    inputs: {
      url: opts.url || null,
      specFile: opts.specFile || null,
      logFile: opts.logFile || null,
    },
    tls: tlsResult,
    exposures,
    exposedCategories,
    readinessScore,
    scoreBreakdown,
  };

  const cbom = buildCbomJson(scanResult);
  const cbomDir = path.dirname(opts.cbomOutput);
  if (cbomDir && cbomDir !== '.') {
    fs.mkdirSync(cbomDir, { recursive: true });
  }
  fs.writeFileSync(opts.cbomOutput, JSON.stringify(cbom, null, 2) + '\n', 'utf8');

  writeGithubOutput('readiness-score', readinessScore);
  writeGithubOutput('hybrid-pq-supported', Boolean(tlsResult?.pqProbe?.hybridPqSupported));
  writeGithubOutput('cbom-file', opts.cbomOutput);
  writeGithubOutput('report-json', JSON.stringify(scanResult));
  writeStepSummary(scanResult, opts.cbomOutput);

  return { scanResult, cbom };
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isCli) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    const { scanResult } = await runScan(opts);
    if (opts.json) {
      console.log(JSON.stringify(scanResult, null, 2));
    } else {
      console.log(
        `withnen-scan: readinessScore=${scanResult.readinessScore}/100 ` +
          `hybridPq=${Boolean(scanResult.tls?.pqProbe?.hybridPqSupported)} ` +
          `findings=${scanResult.exposures.length} cbom=${opts.cbomOutput}`,
      );
    }
    if (opts.failBelowScore > 0 && scanResult.readinessScore < opts.failBelowScore) {
      console.error(
        `Readiness score ${scanResult.readinessScore} is below threshold ${opts.failBelowScore}.`,
      );
      process.exit(1);
    }
  } catch (err) {
    console.error(`withnen-scan error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

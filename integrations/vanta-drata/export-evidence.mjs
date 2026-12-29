#!/usr/bin/env node
/**
 * Vanta / Drata compliance evidence exporter.
 * Uses @withnen/gateway AuditLog and @withnen/server issueAttestation() with zero fake metrics.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AuditLog } from '@withnen/gateway';
import {
  generateSigningKeypair,
  issueAttestation,
  setServerIdentity,
  verifyAttestation,
} from '@withnen/server';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const opts = {
    auditLog: process.env.NEN_AUDIT_LOG_PATH || '',
    endpoint: process.env.NEN_ATTESTATION_ENDPOINT || 'https://api.example.com',
    securityMode: process.env.NEN_SECURITY_MODE || 'hybrid',
    from: process.env.NEN_ATTESTATION_FROM || '',
    to: process.env.NEN_ATTESTATION_TO || '',
    out: process.env.NEN_EVIDENCE_OUT || '',
    mappingFile: path.join(__dirname, 'evidence-mapping.json'),
    ephemeralAttestation: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--audit-log' && argv[i + 1] !== undefined) opts.auditLog = argv[++i];
    else if (arg === '--endpoint' && argv[i + 1] !== undefined) opts.endpoint = argv[++i];
    else if (arg === '--security-mode' && argv[i + 1] !== undefined) opts.securityMode = argv[++i];
    else if (arg === '--from' && argv[i + 1] !== undefined) opts.from = argv[++i];
    else if (arg === '--to' && argv[i + 1] !== undefined) opts.to = argv[++i];
    else if (arg === '--out' && argv[i + 1] !== undefined) opts.out = argv[++i];
    else if (arg === '--mapping' && argv[i + 1] !== undefined) opts.mappingFile = argv[++i];
    else if (arg === '--ephemeral-attestation') opts.ephemeralAttestation = true;
    else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: export-evidence.mjs [--audit-log <ndjson>] [--endpoint <url>] ' +
          '[--security-mode hybrid|pqc-only] [--from <iso>] [--to <iso>] ' +
          '[--ephemeral-attestation] [--out <file>]',
      );
      process.exit(0);
    }
  }
  return opts;
}

function hashAuditRecord(r) {
  const canonical = JSON.stringify([
    r.seq,
    r.ts,
    r.event,
    r.sessionId ?? '',
    r.method ?? '',
    r.path ?? '',
    r.status ?? '',
    r.code ?? '',
    r.prevHash,
  ]);
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function verifyPreChainedRecords(records) {
  const GENESIS = '0'.repeat(64);
  let prev = records.length > 0 ? records[0].prevHash : GENESIS;
  for (const r of records) {
    if (r.prevHash !== prev) return { valid: false, brokenAtSeq: r.seq };
    if (hashAuditRecord(r) !== r.hash) return { valid: false, brokenAtSeq: r.seq };
    prev = r.hash;
  }
  return { valid: true };
}

function loadAuditExport(auditLogPath) {
  const log = new AuditLog();
  if (!auditLogPath) {
    return { source: 'empty-audit-log', exportData: log.export() };
  }

  const raw = fs.readFileSync(auditLogPath, 'utf8');
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { source: auditLogPath, exportData: log.export() };
  }

  const parsed = lines.map((line) => JSON.parse(line));
  const looksPreChained = parsed.every(
    (item) => typeof item.seq === 'number' && typeof item.hash === 'string' && typeof item.prevHash === 'string',
  );

  if (looksPreChained) {
    const summary = {};
    for (const r of parsed) {
      summary[r.event] = (summary[r.event] ?? 0) + 1;
    }
    const baseExport = new AuditLog();
    for (const r of parsed) {
      baseExport.append({
        type: r.event,
        ts: r.ts,
        sessionId: r.sessionId,
        method: r.method,
        path: r.path,
        status: r.status,
        code: r.code,
      });
    }
    const controls = baseExport.export().controls;
    return {
      source: auditLogPath,
      exportData: {
        generatedAt: new Date().toISOString(),
        recordCount: parsed.length,
        integrity: verifyPreChainedRecords(parsed),
        summary,
        controls,
        records: parsed,
      },
    };
  }

  for (const ev of parsed) {
    log.append({
      type: ev.type || ev.event,
      ts: ev.ts ?? Date.now(),
      sessionId: ev.sessionId,
      method: ev.method,
      path: ev.path,
      status: ev.status,
      code: ev.code,
      detail: ev.detail,
    });
  }
  return { source: auditLogPath, exportData: log.export() };
}

function buildAttestation(opts) {
  const skB64 = process.env.NEN_SERVER_SIGNING_SECRET_KEY || '';
  const pkB64 = process.env.NEN_SERVER_SIGNING_PUBLIC_KEY || '';

  let secretKey;
  let publicKey;
  let ephemeralTestKey = false;

  if (skB64 && pkB64) {
    secretKey = new Uint8Array(Buffer.from(skB64, 'base64'));
    publicKey = new Uint8Array(Buffer.from(pkB64, 'base64'));
  } else if (opts.ephemeralAttestation) {
    const kp = generateSigningKeypair();
    secretKey = kp.secretKey;
    publicKey = kp.publicKey;
    ephemeralTestKey = true;
  } else {
    return {
      configured: false,
      reason:
        'Set NEN_SERVER_SIGNING_SECRET_KEY and NEN_SERVER_SIGNING_PUBLIC_KEY, or pass --ephemeral-attestation for local verification.',
    };
  }

  setServerIdentity(secretKey, publicKey);
  const mode = opts.securityMode === 'pqc-only' ? 'pqc-only' : 'hybrid';
  const issued = issueAttestation({
    endpoint: opts.endpoint,
    securityMode: mode,
    ...(opts.from ? { from: opts.from } : {}),
    ...(opts.to ? { to: opts.to } : {}),
  });
  const verified = verifyAttestation(issued.attestation, issued.signature, issued.publicKey);

  return {
    configured: true,
    ephemeralTestKey,
    verified,
    ...issued,
  };
}

function evaluateMappings(mapping, auditExport, attestation) {
  const summary = auditExport.summary || {};
  const results = {};

  for (const [framework, controls] of Object.entries(mapping.frameworks || {})) {
    results[framework] = controls.map((ctrl) => {
      const eventCounts = {};
      let observedCount = 0;
      for (const ev of ctrl.auditEvents || []) {
        const count = summary[ev] ?? 0;
        eventCounts[ev] = count;
        observedCount += count;
      }

      const attestationOk = !ctrl.attestationRequired || Boolean(attestation.configured && attestation.verified);
      const status =
        observedCount > 0 && auditExport.integrity?.valid && attestationOk
          ? 'evidence_present'
          : !auditExport.integrity?.valid
            ? 'integrity_failed'
            : ctrl.attestationRequired && !attestation.configured
              ? 'attestation_unconfigured'
              : 'no_events_observed';

      return {
        controlId: ctrl.controlId,
        title: ctrl.title,
        vantaArtifactType: ctrl.vantaArtifactType,
        drataControlCode: ctrl.drataControlCode,
        status,
        observedEventCounts: eventCounts,
        attestationIncluded: Boolean(attestation.configured && attestation.verified),
      };
    });
  }

  return results;
}

export function exportComplianceEvidence(opts) {
  const mapping = JSON.parse(fs.readFileSync(opts.mappingFile, 'utf8'));
  const { source, exportData } = loadAuditExport(opts.auditLog);
  const attestation = buildAttestation(opts);
  const controlEvaluations = evaluateMappings(mapping, exportData, attestation);

  return {
    schemaVersion: '1.0.0',
    exportedAt: new Date().toISOString(),
    auditSource: source,
    auditExport: exportData,
    attestation,
    controlEvaluations,
  };
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isCli) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    const bundle = exportComplianceEvidence(opts);
    const json = JSON.stringify(bundle, null, 2) + '\n';
    if (opts.out) {
      fs.writeFileSync(opts.out, json, 'utf8');
      console.log(`Wrote compliance evidence bundle to ${opts.out}`);
    } else {
      process.stdout.write(json);
    }
  } catch (err) {
    console.error(`export-evidence error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

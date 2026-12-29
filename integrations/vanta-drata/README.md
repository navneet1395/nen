# Vanta and Drata Compliance Evidence Integration

Export hash-chained audit logs from `@withnen/gateway` and signed `NEN-ATTESTATION-1` artifacts from `@withnen/server` for Vanta and Drata audits.

## Trust boundary

Nen runs on top of TLS (`TLS + Nen`). Data between the client and the Nen endpoint or `@withnen/gateway` stays ciphertext, and the endpoint holds plaintext by design. Audit records store event metadata only, never request or response payloads.

## Control mappings

`evidence-mapping.json` maps five compliance controls across three frameworks:

- `SOC2` `CC6.1`: Maps `handshake` audit events and signed `issueAttestation()` output.
- `SOC2` `CC7.2`: Maps `auth.failed`, `decrypt.failed`, `request.rejected`, and `license.blocked` events.
- `HIPAA` `§164.312(e)(1)`: Maps `handshake` and `terminate` events plus `NEN-ATTESTATION-1` coverage windows.
- `PCI-DSS` `Req 3.6`: Maps `handshake`, `rotate`, and `rekey` events plus `issueAttestation()` suite claims.
- `PCI-DSS` `Req 10`: Maps `auth.failed`, `decrypt.failed`, and `request.rejected` hash-chained records.

## Export an evidence bundle

Run `export-evidence.mjs` against a real NDJSON audit log from `gateway.audit.export()` or an `AuditSink`.

```bash
node integrations/vanta-drata/export-evidence.mjs \
  --audit-log /var/log/nen-audit.ndjson \
  --endpoint https://api.example.com \
  --out vanta-evidence.json
```

## Sign the server attestation

Set base64 DER `ML-DSA-65` keys before you run the exporter so `issueAttestation()` signs the bundle.

```bash
export NEN_SERVER_SIGNING_SECRET_KEY="<base64-pkcs8-ml-dsa-65-secret-key>"
export NEN_SERVER_SIGNING_PUBLIC_KEY="<base64-spki-ml-dsa-65-public-key>"
node integrations/vanta-drata/export-evidence.mjs --out vanta-evidence.json
```

If no signing key exists, the script sets `attestation.configured` to `false` instead of fabricating a signature.

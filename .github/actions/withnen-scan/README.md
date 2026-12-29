# `withnen-scan` GitHub Action

This action checks TLS edges for hybrid post-quantum key exchange (`X25519MLKEM768`) and scans OpenAPI specifications or logs for plaintext field exposure. It uses Node.js built-ins only and writes a CycloneDX `1.5` CBOM JSON report.

## Trust boundary

Nen runs on top of TLS (`TLS + Nen`). TLS protects the network channel, and Nen keeps the request and response JSON bodies as ciphertext past TLS termination. Endpoints hold plaintext by design.

## Inputs

| Input | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `url` | No | `""` | Target `https://` API URL to probe for TLS `1.3` and `X25519MLKEM768`. |
| `spec-file` | No | `""` | Path to an OpenAPI `3.x` or Swagger `2.0` JSON or YAML file. |
| `log-file` | No | `""` | Path to a log file to inspect for plaintext tokens or fields. |
| `cbom-output` | No | `"withnen-cbom.json"` | Output file path for the CycloneDX `1.5` CBOM JSON file. |
| `fail-below-score` | No | `"0"` | Exit with code `1` if `readinessScore` falls below this number. |

## Outputs

| Output | Description |
| :--- | :--- |
| `readiness-score` | Deterministic score from `0` to `100`. |
| `hybrid-pq-supported` | `true` if the TLS edge selects `X25519MLKEM768` or `X25519Kyber768Draft00`. |
| `cbom-file` | File path of the CycloneDX `1.5` CBOM report. |
| `report-json` | Compact JSON string of the scan result. |

## Usage

Add a step to your workflow and pass at least one input.

```yaml
- name: Run withnen-scan
  uses: ./.github/actions/withnen-scan
  with:
    url: https://api.example.com
    spec-file: openapi.yaml
    cbom-output: artifacts/withnen-cbom.json
    fail-below-score: "70"
```

## Local CLI usage

Run the script directly with Node.js `18` or newer.

```bash
node .github/actions/withnen-scan/scan.mjs \
  --url https://api.example.com \
  --spec-file openapi.yaml \
  --cbom-output withnen-cbom.json \
  --fail-below-score 70
```

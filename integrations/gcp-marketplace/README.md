# Google Cloud Marketplace Deployment Guide

Deploy `@withnen/gateway` on Google Cloud Run with `cloud-run-service.yaml`.

## Trust boundary

Nen runs on top of TLS (`TLS + Nen`). Cloud Run terminates TLS at the Google edge, and Nen keeps JSON bodies as ciphertext until `@withnen/gateway` decrypts them. The gateway forwards plaintext to `upstream` inside your VPC connector or private network.

## Container entrypoint

The Cloud Run service starts `node:http` with `createNenGateway` and `gateway.nodeHandler`.

```js
import { createServer } from "node:http";
import { createNenGateway } from "@withnen/gateway";

const gateway = createNenGateway({
  upstream: process.env.NEN_UPSTREAM_URL,
  license: process.env.NEN_LICENSE,
  licenseAuthorityPublicKeyB64: process.env.NEN_LICENSE_AUTHORITY_PUBLIC_KEY,
  enforcement: "fail-closed",
});

createServer(gateway.nodeHandler).listen(Number(process.env.PORT || 8080), "0.0.0.0");
```

## Required configuration

- `NEN_UPSTREAM_URL`: Set this to your upstream service URL.
- `NEN_LICENSE`: Store the signed `nen_lic_...` token in Google Secret Manager.
- `NEN_LICENSE_AUTHORITY_PUBLIC_KEY`: Store the base64 SPKI authority public key in Google Secret Manager.

## Health and metrics

- `GET /healthz`: Serves startup and liveness probes with license status JSON.
- `GET /metrics`: Exposes Prometheus text counters for Cloud Monitoring or Prometheus scrapers.

## Deploy to Cloud Run

1. Push an image that contains `@withnen/gateway` to Artifact Registry.
2. Create the `withnen-license` and `withnen-authority-public-key` secrets in Secret Manager.
3. Update `PROJECT_ID`, `REGION`, and `NEN_UPSTREAM_URL` in `integrations/gcp-marketplace/cloud-run-service.yaml`.
4. Run `gcloud run services replace integrations/gcp-marketplace/cloud-run-service.yaml`.

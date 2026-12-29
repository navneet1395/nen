# AWS Marketplace Deployment Guide

Deploy `@withnen/gateway` on AWS ECS Fargate with the included CloudFormation and ECS task templates.

## Trust boundary

Nen runs on top of TLS (`TLS + Nen`). TLS protects the network channel, and Nen keeps JSON bodies as ciphertext between the client and `@withnen/gateway`. The gateway decrypts payloads inside your VPC and forwards plaintext to `upstream`.

## Container entrypoint

These templates use the `@withnen/gateway` library entrypoint directly with `node:http`.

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

## Required environment variables

- `NEN_UPSTREAM_URL`: Set this to your internal service URL.
- `NEN_LICENSE`: Store your signed `nen_lic_...` token in AWS Secrets Manager.
- `NEN_LICENSE_AUTHORITY_PUBLIC_KEY`: Store the base64 SPKI authority public key in AWS Secrets Manager.

## Control-plane endpoints

- `GET /healthz`: Returns JSON with `status` (`"ok"` or `"blocked"`) and `license` state.
- `GET /metrics`: Returns Prometheus text metrics for your scraper.

## Deploy with CloudFormation

1. Build a container image that installs `@withnen/gateway` into `/app`.
2. Store `NEN_LICENSE` and `NEN_LICENSE_AUTHORITY_PUBLIC_KEY` in AWS Secrets Manager.
3. Run `aws cloudformation deploy` with `integrations/aws-marketplace/cloudformation-gateway.yaml`.
4. Attach an HTTPS listener with an ACM certificate to the load balancer.

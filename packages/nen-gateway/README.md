# @withnen/gateway

**The Nen Gateway — a server-side confidentiality boundary for your API.**

One embeddable pipeline gives you, at a single control point you own:

- **Cryptography** — terminates the Nen session: post-quantum (ML-KEM-768)
  handshake, per-request authentication + replay defense, payload decrypt/encrypt.
- **Traffic** — forwards the *decrypted* request to your upstream over your
  trusted network and re-encrypts the reply. **Your backend needs no SDK.**
- **Observability** — Prometheus metrics, structured JSON logs, and an event bus
  you can hang an OpenTelemetry exporter off.
- **Compliance** — a tamper-evident, hash-chained audit log with an evidence
  export mapped to SOC2 / HIPAA / PCI controls.

> **Honest boundary.** The Gateway *is* an endpoint — it holds plaintext by
> design, which is exactly why it's the right place to observe and audit.
> Everything **between the client and the Gateway** stays post-quantum
> ciphertext (CDN, edge, logs, proxies). It runs **with** TLS (additive) and is
> **not** a TLS replacement.

This is a **paid, license-gated** product. See [Licensing](#licensing).

## Install

```bash
npm install @withnen/gateway @withnen/server
```

## Quick start (library-first)

```ts
import { createNenGateway } from "@withnen/gateway";
import { setSessionStore, RedisSessionStore } from "@withnen/server";
import { createServer } from "node:http";

setSessionStore(new RedisSessionStore(redisClient));

const gateway = createNenGateway({
  upstream: "http://127.0.0.1:8080",   // your SDK-free backend
  license: process.env.NEN_LICENSE,     // paid license token
});

// Mount anywhere a Node handler fits — Express, Fastify, or raw node:http:
createServer(gateway.nodeHandler).listen(3000);
```

The client side is unchanged — the same `@withnen/client`:

```ts
import { NenClient } from "@withnen/client";
const client = new NenClient("https://gateway.example.com");
await client.handshake();
const data = await client.nenFetch("/api/orders", {
  method: "POST",
  body: JSON.stringify({ item: "sku_123" }),
});
```

## Request flow

```
request
  ├─ control plane?  (GET /metrics, GET /healthz)   → served, ungated
  ├─ license gate    (fail-closed kill switch)       → 402 if inactive
  ├─ session route?  (/api/nen/*)                    → handshake / rotate / …
  └─ else            → verify → decrypt → forward → re-encrypt
```

## Observability

- `GET /metrics` — Prometheus exposition (handshakes, PQ negotiation, rekeys,
  auth/decrypt failures by `ISO-xxxx` code, response classes, avg latency).
- `GET /healthz` — liveness + license state.
- Structured logs: one JSON line per event — **metadata only, never payloads**.
- `gateway.events.on(fn)` — subscribe for a custom / OpenTelemetry exporter.

```ts
const gateway = createNenGateway({ upstream, license,
  observability: { service: "orders-gateway", logSink: (line) => pino.info(line) },
});
gateway.metrics?.snapshot();      // programmatic read
gateway.metrics?.toPrometheus();  // raw exposition text
```

## Compliance

```ts
const evidence = gateway.audit!.export();
//  { integrity: { valid: true }, summary: {...},
//    controls: [{ framework: "SOC2", control: "CC6.1", evidence: "…" }, …],
//    records: [ { seq, ts, event, hash, prevHash, … } ] }
```

Each record chains to the previous one (`hash_n = SHA256(hash_{n-1} || record_n)`),
so `gateway.audit.verifyIntegrity()` proves the log wasn't altered after the fact.

## Licensing

The Gateway verifies a signed license token (ML-DSA-65) against the embedded Nen
authority key on every start and refresh:

- **`fail-closed`** (default): missing / invalid / expired / revoked → the data
  plane is blocked (`402`/`403`); the control plane stays visible.
- **`fail-open`**: serve with a warning status — evaluation / grace only.
- **Remote kill switch**: set `revocationUrl` and Nen can disable a *deployed*
  license without a new build (`{ "disabled": true }` or `{ "revoked": [id] }`).

```ts
createNenGateway({
  upstream,
  license: process.env.NEN_LICENSE,
  enforcement: "fail-closed",
  revocationUrl: "https://license.withnen.com/revocations",
});
```

## Roadmap (phased)

| Phase | Scope | Status |
| :- | :- | :- |
| **v0.1** | Embeddable library: crypto proxy, metrics/logs, audit log, licensing | **this release** |
| v0.2 | Standalone process + Docker image + config file | seam in place |
| v0.3 | TLS termination options, rate limiting, health/readiness probes | planned |
| v0.4 | OpenTelemetry traces exporter, payload-redaction inspection (opt-in) | planned |
| v0.5 | Evidence export CLI + signed attestation bundles | planned |

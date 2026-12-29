import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import path from "node:path";
import {
  REPO_ROOT,
  getWorkspaceRequire,
  loadWwwModule,
  makeNextRequest,
  withEnv,
} from "./helpers.mjs";

const UNSET_STRIPE_ENV = {
  STRIPE_SECRET_KEY: undefined,
  STRIPE_PRICE_CLOUD_MONTHLY: undefined,
  STRIPE_PRICE_TEAM_MONTHLY: undefined,
  STRIPE_WEBHOOK_SECRET: undefined,
  NEN_LICENSE_SIGNING_KEY: undefined,
  NEN_LICENSE_AUTHORITY_PUBLIC_KEY: undefined,
};

const UNSET_LEAD_ENV = {
  LEADS_WEBHOOK_URL: undefined,
  LEADS_WEBHOOK_TOKEN: undefined,
  RESEND_API_KEY: undefined,
  LEADS_TO_EMAIL: undefined,
  LEADS_FROM_EMAIL: undefined,
  REDIS_URL: undefined,
};

function startWebhookServer(handler) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const rawBody = Buffer.concat(chunks).toString("utf8");
      await handler(req, rawBody, res);
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        server,
        url: `http://127.0.0.1:${addr.port}/webhook`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

test("M1: validateWorkEmail accepts corporate domains and rejects free/invalid emails", async () => {
  const { validateWorkEmail } = await loadWwwModule("apps/www/src/lib/leads.ts");

  const valid = validateWorkEmail("  Alice@AcmeCorp.IO ");
  assert.equal(valid.ok, true);
  assert.equal(valid.normalized, "alice@acmecorp.io");

  for (const bad of ["", "not-an-email", "a@b", "user@localhost"]) {
    const res = validateWorkEmail(bad);
    assert.equal(res.ok, false, `Expected invalid syntax rejection for ${bad}`);
  }

  for (const domain of [
    "gmail.com",
    "yahoo.com",
    "hotmail.com",
    "outlook.com",
    "icloud.com",
    "aol.com",
    "proton.me",
    "protonmail.com",
  ]) {
    const res = validateWorkEmail(`User@${domain.toUpperCase()}`);
    assert.equal(res.ok, false, `Expected rejection for ${domain}`);
    assert.equal(res.error, "Use a work email address.");
  }
});

test("M1: recordLead returns configured=false when unconfigured and delivers to webhook when configured", async () => {
  const { recordLead } = await loadWwwModule("apps/www/src/lib/leads.ts");

  await withEnv(UNSET_LEAD_ENV, async () => {
    const res = await recordLead({
      source: "pqc-migration",
      workEmail: "sec@acme.io",
      name: "Alice",
      company: "Acme",
    });
    assert.equal(res.ok, false);
    assert.equal(res.configured, false);
    assert.equal(res.delivered, false);
    assert.ok(typeof res.error === "string" && res.error.length > 0);
  });

  const received = [];
  const srv = await startWebhookServer(async (req, rawBody, res) => {
    received.push({
      method: req.method,
      auth: req.headers.authorization,
      contentType: req.headers["content-type"],
      body: JSON.parse(rawBody),
    });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  });

  try {
    await withEnv(
      {
        ...UNSET_LEAD_ENV,
        LEADS_WEBHOOK_URL: srv.url,
        LEADS_WEBHOOK_TOKEN: "tok_test_123",
      },
      async () => {
        const res = await recordLead({
          source: "pqc-migration",
          workEmail: "sec@acme.io",
          name: "Alice",
          company: "Acme",
        });
        assert.equal(res.ok, true);
        assert.equal(res.configured, true);
        assert.equal(res.delivered, true);
        assert.deepEqual(res.sinks, ["webhook"]);
        assert.equal(received.length, 1);
        assert.equal(received[0].method, "POST");
        assert.equal(received[0].auth, "Bearer tok_test_123");
        assert.equal(received[0].body.workEmail, "sec@acme.io");
      },
    );
  } finally {
    await srv.close();
  }
});

test("M1: POST /api/checkout returns 503 when Stripe keys are unset and 400 on invalid tier", async () => {
  const { POST } = await loadWwwModule("apps/www/src/app/api/checkout/route.ts");

  await withEnv(UNSET_STRIPE_ENV, async () => {
    for (const tier of ["cloud", "team"]) {
      const req = makeNextRequest("https://withnen.com/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tier, email: "buyer@acme.io" }),
      });
      const res = await POST(req);
      assert.equal(res.status, 503);
      const body = await res.json();
      assert.equal(body.ok, false);
      assert.equal(body.configured, false);
      assert.ok(typeof body.error === "string" && body.error.length > 0);
    }
  });

  await withEnv(
    {
      ...UNSET_STRIPE_ENV,
      STRIPE_SECRET_KEY: "sk_test_dummy",
      STRIPE_PRICE_CLOUD_MONTHLY: "price_cloud",
      STRIPE_PRICE_TEAM_MONTHLY: "price_team",
    },
    async () => {
      const req = makeNextRequest("https://withnen.com/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tier: "enterprise" }),
      });
      const res = await POST(req);
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.ok, false);
    },
  );
});

test("M1: GET and POST /api/checkout/session enforce env configuration and Stripe webhook signatures", async () => {
  const { GET, POST } = await loadWwwModule("apps/www/src/app/api/checkout/session/route.ts");

  // GET unconfigured (missing both) -> 503
  await withEnv(UNSET_STRIPE_ENV, async () => {
    const req = makeNextRequest(
      "https://withnen.com/api/checkout/session?session_id=cs_test_123",
      { method: "GET" },
    );
    const res = await GET(req);
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.configured, false);
  });

  // GET missing NEN_LICENSE_SIGNING_KEY only -> 503
  await withEnv(
    { ...UNSET_STRIPE_ENV, STRIPE_SECRET_KEY: "sk_test_dummy" },
    async () => {
      const req = makeNextRequest(
        "https://withnen.com/api/checkout/session?session_id=cs_test_123",
        { method: "GET" },
      );
      const res = await GET(req);
      assert.equal(res.status, 503);
      const body = await res.json();
      assert.equal(body.ok, false);
      assert.equal(body.configured, false);
    },
  );

  // GET missing session_id when configured -> 400
  await withEnv(
    {
      ...UNSET_STRIPE_ENV,
      STRIPE_SECRET_KEY: "sk_test_dummy",
      NEN_LICENSE_SIGNING_KEY: "AAAA",
    },
    async () => {
      const req = makeNextRequest("https://withnen.com/api/checkout/session", {
        method: "GET",
      });
      const res = await GET(req);
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.ok, false);
    },
  );

  // POST without STRIPE_WEBHOOK_SECRET -> 503
  await withEnv(UNSET_STRIPE_ENV, async () => {
    const req = makeNextRequest("https://withnen.com/api/checkout/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "checkout.session.completed" }),
    });
    const res = await POST(req);
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.configured, false);
  });

  // POST with bad signature -> 400
  await withEnv(
    { ...UNSET_STRIPE_ENV, STRIPE_WEBHOOK_SECRET: "whsec_test_secret" },
    async () => {
      const req = makeNextRequest("https://withnen.com/api/checkout/session", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "stripe-signature": "t=1700000000,v1=deadbeef",
        },
        body: JSON.stringify({
          type: "checkout.session.completed",
          data: { object: { id: "cs_test_123" } },
        }),
      });
      const res = await POST(req);
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.ok, false);
    },
  );

  // POST with valid signature for checkout.session.completed, missing STRIPE_SECRET_KEY/NEN_LICENSE_SIGNING_KEY -> 503
  await withEnv(
    { ...UNSET_STRIPE_ENV, STRIPE_WEBHOOK_SECRET: "whsec_test_secret" },
    async () => {
      const payload = JSON.stringify({
        id: "evt_123",
        type: "checkout.session.completed",
        data: { object: { id: "cs_test_123" } },
      });
      const ts = Math.floor(Date.now() / 1000);
      const sig = crypto
        .createHmac("sha256", "whsec_test_secret")
        .update(`${ts}.${payload}`)
        .digest("hex");
      const req = makeNextRequest("https://withnen.com/api/checkout/session", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "stripe-signature": `t=${ts},v1=${sig}`,
        },
        body: payload,
      });
      const res = await POST(req);
      assert.equal(res.status, 503);
      const body = await res.json();
      assert.equal(body.ok, false);
      assert.equal(body.configured, false);
    },
  );
});

test("M1: POST /api/assessment validates work email and returns 503 without sinks", async () => {
  const { POST } = await loadWwwModule("apps/www/src/app/api/assessment/route.ts");

  await withEnv(UNSET_LEAD_ENV, async () => {
    // Reject free email
    const freeReq = makeNextRequest("https://withnen.com/api/assessment", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Alice",
        workEmail: "alice@gmail.com",
        company: "Acme",
        stack: "Next.js",
        timeline: "30 days",
      }),
    });
    const freeRes = await POST(freeReq);
    assert.equal(freeRes.status, 400);
    const freeBody = await freeRes.json();
    assert.equal(freeBody.ok, false);

    // Reject invalid email
    const badReq = makeNextRequest("https://withnen.com/api/assessment", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Alice",
        workEmail: "bad-email",
        company: "Acme",
        stack: "Next.js",
        timeline: "30 days",
      }),
    });
    const badRes = await POST(badReq);
    assert.equal(badRes.status, 400);

    // Valid payload without sinks -> 503
    const validReq = makeNextRequest("https://withnen.com/api/assessment", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Alice",
        workEmail: "alice@acme.io",
        company: "Acme",
        stack: "Next.js + Fastify",
        timeline: "30 days",
      }),
    });
    const unconfRes = await POST(validReq);
    assert.equal(unconfRes.status, 503);
    const unconfBody = await unconfRes.json();
    assert.equal(unconfBody.ok, false);
    assert.equal(unconfBody.configured, false);
    assert.equal(unconfBody.delivered, false);
  });
});

test("M1: @withnen/gateway issueLicense() + verifyLicense() round-trips via NEN_LICENSE_AUTHORITY_PUBLIC_KEY", async () => {
  const req = getWorkspaceRequire();
  const gateway = req(path.join(REPO_ROOT, "packages/nen-gateway/dist/index.js"));
  const seal = req(path.join(REPO_ROOT, "packages/nen-seal/dist/index.js"));
  const coreCrypto = req("@withnen/core-crypto");

  const kp = seal.generateSigningKeypair();
  const pkB64 = coreCrypto.nen_to_base64(kp.publicKey);
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const token = gateway.issueLicense(
    {
      id: "lic_cs_test_01",
      sub: "sec@acme.io",
      plan: "team",
      features: ["proxy", "metrics", "tracing", "audit", "tls", "sso"],
      exp,
    },
    kp.secretKey,
  );
  assert.ok(token.startsWith("nen_lic_"));

  // Without NEN_LICENSE_AUTHORITY_PUBLIC_KEY, embedded placeholder rejects the token
  await withEnv({ NEN_LICENSE_AUTHORITY_PUBLIC_KEY: undefined }, async () => {
    const failStatus = gateway.verifyLicense(token);
    assert.equal(failStatus.active, false);
    assert.equal(failStatus.state, "invalid");
  });

  // With NEN_LICENSE_AUTHORITY_PUBLIC_KEY set, verifyLicense succeeds without explicit options
  await withEnv({ NEN_LICENSE_AUTHORITY_PUBLIC_KEY: pkB64 }, async () => {
    const okStatus = gateway.verifyLicense(token);
    assert.equal(okStatus.active, true);
    assert.equal(okStatus.state, "active");
    assert.equal(okStatus.claims.id, "lic_cs_test_01");
    assert.equal(okStatus.claims.sub, "sec@acme.io");
    assert.equal(okStatus.claims.plan, "team");

    // Tampered token must fail
    const [head, sig] = token.split(".");
    const flipped = head.slice(0, -1) + (head.endsWith("A") ? "B" : "A") + "." + sig;
    const tampered = gateway.verifyLicense(flipped);
    assert.equal(tampered.active, false);
    assert.equal(tampered.state, "invalid");
  });
});

test("M1: mintLicenseForPaidSession mints verifiable ML-DSA-65 license for paid Stripe sessions and rejects unpaid sessions with 402", async () => {
  const req = getWorkspaceRequire();
  const gateway = req(path.join(REPO_ROOT, "packages/nen-gateway/dist/index.js"));
  const seal = req(path.join(REPO_ROOT, "packages/nen-seal/dist/index.js"));
  const coreCrypto = req("@withnen/core-crypto");
  const { mintLicenseForPaidSession } = await loadWwwModule("apps/www/src/lib/stripe.ts");

  const kp = seal.generateSigningKeypair();
  const skB64 = coreCrypto.nen_to_base64(kp.secretKey);
  const pkB64 = coreCrypto.nen_to_base64(kp.publicKey);
  const origFetch = globalThis.fetch;

  try {
    await withEnv(
      {
        ...UNSET_STRIPE_ENV,
        STRIPE_SECRET_KEY: "sk_test_dummy",
        NEN_LICENSE_SIGNING_KEY: skB64,
        NEN_LICENSE_AUTHORITY_PUBLIC_KEY: pkB64,
      },
      async () => {
        // Unpaid session -> 402
        globalThis.fetch = async () =>
          new Response(
            JSON.stringify({
              id: "cs_unpaid_1",
              payment_status: "unpaid",
              status: "open",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        const unpaid = await mintLicenseForPaidSession("cs_unpaid_1");
        assert.equal(unpaid.ok, false);
        assert.equal(unpaid.status, 402);

        // Paid cloud session -> 200 + verifiable license
        const futureExp = Math.floor(Date.now() / 1000) + 86400;
        globalThis.fetch = async () =>
          new Response(
            JSON.stringify({
              id: "cs_paid_cloud_1",
              payment_status: "paid",
              status: "complete",
              customer_details: { email: "ops@acme.io" },
              metadata: { nen_tier: "cloud" },
              subscription: {
                items: { data: [{ current_period_end: futureExp }] },
              },
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        const minted = await mintLicenseForPaidSession("cs_paid_cloud_1");
        assert.equal(minted.ok, true);
        assert.equal(minted.tier, "cloud");
        assert.equal(minted.customerEmail, "ops@acme.io");
        assert.ok(minted.license.startsWith("nen_lic_"));

        const verified = gateway.verifyLicense(minted.license);
        assert.equal(verified.active, true);
        assert.equal(verified.claims.plan, "cloud");
        assert.equal(verified.claims.id, "lic_cs_paid_cloud_1");
      },
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

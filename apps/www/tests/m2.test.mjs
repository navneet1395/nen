import test from "node:test";
import assert from "node:assert/strict";
import { loadWwwModule, makeNextRequest, withEnv } from "./helpers.mjs";

const UNSET_META_ENV = {
  META_PIXEL_ID: undefined,
  NEXT_PUBLIC_META_PIXEL_ID: undefined,
  META_CAPI_ACCESS_TOKEN: undefined,
  META_TEST_EVENT_CODE: undefined,
};

const VALID_EVENTS = [
  "ScanCompleted",
  "DemoInteracted",
  "AssessmentBooked",
  "CheckoutStarted",
];

test("M2: POST /api/meta-capi rejects invalid events with 400", async () => {
  const { POST } = await loadWwwModule("apps/www/src/app/api/meta-capi/route.ts");

  await withEnv(
    {
      ...UNSET_META_ENV,
      META_PIXEL_ID: "1234567890",
      META_CAPI_ACCESS_TOKEN: "EAAB_dummy_token",
    },
    async () => {
      for (const badEvent of ["Purchase", "PageView", "", null, 123]) {
        const req = makeNextRequest("https://withnen.com/api/meta-capi", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ eventName: badEvent }),
        });
        const res = await POST(req);
        assert.equal(res.status, 400, `Expected 400 for eventName=${String(badEvent)}`);
        const body = await res.json();
        assert.equal(body.ok, false);
      }

      const badJsonReq = makeNextRequest("https://withnen.com/api/meta-capi", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{bad-json",
      });
      const badJsonRes = await POST(badJsonReq);
      assert.equal(badJsonRes.status, 400);
    },
  );
});

test("M2: POST /api/meta-capi returns 503 for all 4 valid events when unconfigured", async () => {
  const { POST } = await loadWwwModule("apps/www/src/app/api/meta-capi/route.ts");

  await withEnv(UNSET_META_ENV, async () => {
    for (const eventName of VALID_EVENTS) {
      const req = makeNextRequest("https://withnen.com/api/meta-capi", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          eventName,
          eventId: `evt_${eventName}`,
          eventSourceUrl: "https://withnen.com/scan",
          customData: { tier: "cloud" },
        }),
      });
      const res = await POST(req);
      assert.equal(res.status, 503, `Expected 503 for valid unconfigured event ${eventName}`);
      const body = await res.json();
      assert.equal(body.ok, false);
      assert.equal(body.configured, false);
      assert.ok(typeof body.error === "string" && body.error.length > 0);
    }
  });
});

test("M2: trackMetaEvent() obeys SSR guard when window is undefined and deduplicates eventId in browser", async () => {
  const { trackMetaEvent } = await loadWwwModule("apps/www/src/lib/meta-events.ts");

  // SSR guard: window is undefined in Node
  assert.equal(typeof globalThis.window, "undefined");
  const origFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    return new Response("{}", { status: 200 });
  };
  try {
    const out = await trackMetaEvent("ScanCompleted", { customData: { score: 85 } });
    assert.equal(out, undefined);
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = origFetch;
  }

  // Browser simulation: calls fbq + /api/meta-capi with shared eventId and swallows 503
  const fbqCalls = [];
  const capiRequests = [];
  const prevWindow = globalThis.window;
  globalThis.window = {
    location: { href: "https://withnen.com/scan" },
    fbq: (...args) => fbqCalls.push(args),
  };
  globalThis.fetch = async (url, init) => {
    capiRequests.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ ok: false, configured: false }), { status: 503 });
  };

  try {
    await trackMetaEvent("CheckoutStarted", {
      eventId: "evt_dedup_1",
      customData: { tier: "cloud" },
    });
    assert.equal(fbqCalls.length, 1);
    assert.deepEqual(fbqCalls[0], [
      "trackCustom",
      "CheckoutStarted",
      { tier: "cloud" },
      { eventID: "evt_dedup_1" },
    ]);
    assert.equal(capiRequests.length, 1);
    assert.equal(capiRequests[0].url, "/api/meta-capi");
    assert.equal(capiRequests[0].body.eventName, "CheckoutStarted");
    assert.equal(capiRequests[0].body.eventId, "evt_dedup_1");
  } finally {
    if (prevWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = prevWindow;
    }
    globalThis.fetch = origFetch;
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { REPO_ROOT, getWorkspaceRequire, loadWwwModule } from "./helpers.mjs";

const wwwRequire = getWorkspaceRequire();
const yaml = wwwRequire("js-yaml");

// CloudFormation intrinsic tags for js-yaml
const CFN_TAGS = [
  "Ref",
  "Sub",
  "GetAtt",
  "If",
  "Equals",
  "Not",
  "And",
  "Or",
  "Select",
  "Split",
  "Join",
  "FindInMap",
  "Base64",
  "GetAZs",
  "ImportValue",
  "Condition",
].flatMap((tag) => [
  new yaml.Type(`!${tag}`, {
    kind: "scalar",
    construct: (data) => ({ [`Fn::${tag}`]: data }),
  }),
  new yaml.Type(`!${tag}`, {
    kind: "sequence",
    construct: (data) => ({ [`Fn::${tag}`]: data }),
  }),
  new yaml.Type(`!${tag}`, {
    kind: "mapping",
    construct: (data) => ({ [`Fn::${tag}`]: data }),
  }),
]);
const CFN_SCHEMA = yaml.DEFAULT_SCHEMA.extend(CFN_TAGS);

const REQUIRED_ROUTES = [
  "/scan",
  "/pqc-migration",
  "/docs/gateway",
  "/docs/python",
  "/solutions/hipaa-healthtech",
  "/solutions/pci-fintech",
  "/solutions/private-ai",
];

test("M4: llms.txt and robots.txt contain zero nen.dev references and list all withnen.com routes and packages", () => {
  const llms = fs.readFileSync(path.join(REPO_ROOT, "apps/www/public/llms.txt"), "utf8");
  const robots = fs.readFileSync(path.join(REPO_ROOT, "apps/www/public/robots.txt"), "utf8");

  assert.equal(/nen\.dev/i.test(llms), false, "llms.txt must not reference nen.dev");
  assert.equal(/nen\.dev/i.test(robots), false, "robots.txt must not reference nen.dev");
  assert.match(robots, /https:\/\/withnen\.com\/sitemap\.xml/);

  for (const token of [
    "NEN-PROTOCOL-V3",
    "ML-KEM-768",
    "X25519",
    "HKDF-SHA256",
    "rekey",
    "ML-DSA-65",
    "@withnen/client",
    "@withnen/server",
    "@withnen/ai",
    "@withnen/seal",
    "withnen-seal",
    "@withnen/adapters",
    "@withnen/gateway",
    "PQClean",
  ]) {
    assert.ok(llms.includes(token), `llms.txt must mention ${token}`);
  }

  for (const route of REQUIRED_ROUTES) {
    assert.ok(
      llms.includes(`https://withnen.com${route}`),
      `llms.txt must link to https://withnen.com${route}`,
    );
  }
});

test("M4: sitemap.ts outputs all required withnen.com routes", async () => {
  const { default: sitemap } = await loadWwwModule("apps/www/src/app/sitemap.ts");
  const entries = sitemap();
  assert.ok(Array.isArray(entries) && entries.length > 0);
  const urls = new Set(entries.map((e) => e.url));

  for (const route of REQUIRED_ROUTES) {
    assert.ok(
      urls.has(`https://withnen.com${route}`),
      `sitemap.ts must include https://withnen.com${route}`,
    );
  }
});

test("M4: docs/python/page.mdx documents exact Python withnen-seal parameter order and DER/PQClean boundary", () => {
  const mdx = fs.readFileSync(
    path.join(REPO_ROOT, "apps/www/src/app/docs/python/page.mdx"),
    "utf8",
  );

  const expectedSignatures = [
    /generate_seal_keypair\s*\(\s*\)/,
    /seal\s*\(\s*public_key\s*,\s*plaintext/,
    /open_envelope\s*\(\s*secret_key\s*,\s*envelope/,
    /seal_json\s*\(\s*public_key\s*,\s*obj/,
    /open_json\s*\(\s*secret_key\s*,\s*envelope/,
    /seal_framed\s*\(\s*public_key\s*,\s*plaintext/,
    /open_framed\s*\(\s*secret_key\s*,\s*envelope/,
    /seal_fields\s*\(\s*public_key\s*,\s*obj\s*,\s*fields/,
    /open_fields\s*\(\s*secret_key\s*,\s*obj\s*,\s*fields/,
    /has_sealed_fields\s*\(\s*obj/,
    /generate_signing_keypair\s*\(\s*\)/,
    /seal_webhook\s*\(\s*recipient_public_key\s*,\s*signing_secret_key\s*,\s*event_type\s*,\s*payload/,
    /open_webhook\s*\(\s*secret_key\s*,\s*signing_public_key\s*,\s*envelope\s*,\s*headers/,
    /seal_signed\s*\(\s*public_key\s*,\s*signing_secret_key\s*,\s*plaintext/,
    /open_signed\s*\(\s*secret_key\s*,\s*signing_public_key\s*,\s*envelope/,
  ];

  for (const re of expectedSignatures) {
    assert.match(mdx, re, `docs/python/page.mdx missing expected signature ${re}`);
  }
  assert.match(mdx, /PQClean/);
  assert.match(mdx, /PKCS#8|SPKI|DER/);
});

test("M5: all GitHub Action, AWS, GCP, and Vanta/Drata JSON/YAML files parse and match required structure", () => {
  const actionYml = yaml.load(
    fs.readFileSync(path.join(REPO_ROOT, ".github/actions/withnen-scan/action.yml"), "utf8"),
  );
  assert.ok(actionYml && typeof actionYml === "object");
  const runsScan =
    (actionYml.runs && /scan\.mjs/.test(String(actionYml.runs.main || ""))) ||
    (actionYml.runs &&
      Array.isArray(actionYml.runs.steps) &&
      actionYml.runs.steps.some((step) => /scan\.mjs/.test(String(step.run || ""))));
  assert.ok(runsScan, "action.yml must execute scan.mjs");

  const workflowYml = yaml.load(
    fs.readFileSync(path.join(REPO_ROOT, ".github/workflows/withnen-scan-example.yml"), "utf8"),
  );
  assert.ok(workflowYml && typeof workflowYml === "object" && workflowYml.jobs);

  const ecsJson = JSON.parse(
    fs.readFileSync(
      path.join(REPO_ROOT, "integrations/aws-marketplace/ecs-task-definition.json"),
      "utf8",
    ),
  );
  const ecsStr = JSON.stringify(ecsJson);
  assert.ok(ecsStr.includes("NEN_LICENSE"));
  assert.ok(ecsStr.includes("NEN_LICENSE_AUTHORITY_PUBLIC_KEY"));

  const cfnYaml = yaml.load(
    fs.readFileSync(
      path.join(REPO_ROOT, "integrations/aws-marketplace/cloudformation-gateway.yaml"),
      "utf8",
    ),
    { schema: CFN_SCHEMA },
  );
  assert.ok(cfnYaml && typeof cfnYaml === "object" && cfnYaml.Resources);

  const cloudRunYaml = yaml.load(
    fs.readFileSync(
      path.join(REPO_ROOT, "integrations/gcp-marketplace/cloud-run-service.yaml"),
      "utf8",
    ),
  );
  const cloudRunStr = JSON.stringify(cloudRunYaml);
  assert.ok(cloudRunStr.includes("/healthz"));
  assert.ok(cloudRunStr.includes("NEN_LICENSE"));

  const evidenceMap = JSON.parse(
    fs.readFileSync(
      path.join(REPO_ROOT, "integrations/vanta-drata/evidence-mapping.json"),
      "utf8",
    ),
  );
  const mapStr = JSON.stringify(evidenceMap);
  assert.ok(mapStr.includes("CC6.1") && mapStr.includes("CC7.2"));
  assert.ok(mapStr.includes("164.312"));
  assert.ok(mapStr.includes("PCI"));
});

test("M5: .github/actions/withnen-scan/scan.mjs produces CycloneDX 1.5 CBOM and enforces fail-below-score", () => {
  const actionYml = yaml.load(
    fs.readFileSync(path.join(REPO_ROOT, ".github/actions/withnen-scan/action.yml"), "utf8"),
  );
  const inputKeys = Object.keys(actionYml.inputs || {});

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nen-gh-scan-"));
  const specPath = path.join(tmpDir, "openapi.json");
  const logPath = path.join(tmpDir, "app.log");
  const cbomPath = path.join(tmpDir, "cbom.json");
  const ghOutPath = path.join(tmpDir, "github_output.txt");

  fs.writeFileSync(
    specPath,
    JSON.stringify({
      openapi: "3.0.3",
      paths: {
        "/v1/pay": {
          post: {
            requestBody: {
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      apiKey: { type: "string" },
                      cardNumber: { type: "string" },
                      ssn: { type: "string" },
                      prompt: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    }),
  );
  fs.writeFileSync(
    logPath,
    '2026-12-06T12:00:00Z POST /v1/pay email=alice@acme.io authorization="Bearer secret_tok_123"\n',
  );
  fs.writeFileSync(ghOutPath, "");

  const findInputEnv = (patterns, fallback) => {
    const matched = inputKeys.find((k) => patterns.some((p) => p.test(k)));
    return `INPUT_${(matched || fallback).replace(/[\s-]+/g, "_").toUpperCase()}`;
  };

  const specEnvKey = findInputEnv([/openapi|spec/i], "spec-file");
  const logEnvKey = findInputEnv([/log/i], "log-file");
  const cbomEnvKey = findInputEnv([/cbom|output/i], "cbom-output");
  const failEnvKey = findInputEnv([/fail.*score|threshold/i], "fail-below-score");

  const scanScript = path.join(REPO_ROOT, ".github/actions/withnen-scan/scan.mjs");

  try {
    // Run with fail-below-score = 0 -> exit 0 and valid CBOM
    const passRun = spawnSync(process.execPath, [scanScript], {
      cwd: tmpDir,
      env: {
        ...process.env,
        GITHUB_OUTPUT: ghOutPath,
        [specEnvKey]: specPath,
        [logEnvKey]: logPath,
        [cbomEnvKey]: cbomPath,
        [failEnvKey]: "0",
      },
      encoding: "utf8",
    });
    assert.equal(
      passRun.status,
      0,
      `scan.mjs failed with fail-below-score=0:\nSTDOUT:${passRun.stdout}\nSTDERR:${passRun.stderr}`,
    );
    assert.ok(fs.existsSync(cbomPath), `Expected CBOM file at ${cbomPath}`);
    const cbom = JSON.parse(fs.readFileSync(cbomPath, "utf8"));
    assert.equal(cbom.bomFormat, "CycloneDX");
    assert.equal(cbom.specVersion, "1.5");

    // Run with fail-below-score = 100 -> exit 1 (fixture has 4 categories exposed)
    const failRun = spawnSync(process.execPath, [scanScript], {
      cwd: tmpDir,
      env: {
        ...process.env,
        GITHUB_OUTPUT: ghOutPath,
        [specEnvKey]: specPath,
        [logEnvKey]: logPath,
        [cbomEnvKey]: cbomPath,
        [failEnvKey]: "100",
      },
      encoding: "utf8",
    });
    assert.equal(
      failRun.status,
      1,
      `scan.mjs must exit 1 when score < fail-below-score (got ${failRun.status})`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("M5: integrations/vanta-drata/export-evidence.mjs runs and emits JSON evidence", () => {
  const scriptPath = path.join(REPO_ROOT, "integrations/vanta-drata/export-evidence.mjs");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nen-vanta-"));
  const outFile = path.join(tmpDir, "evidence.json");

  try {
    const out = execFileSync(process.execPath, [scriptPath, "--out", outFile], {
      cwd: tmpDir,
      env: { ...process.env, OUTPUT_PATH: outFile },
      encoding: "utf8",
    });
    const raw = fs.existsSync(outFile) ? fs.readFileSync(outFile, "utf8") : out;
    const parsed = JSON.parse(raw);
    assert.ok(parsed && typeof parsed === "object");
    const serialized = JSON.stringify(parsed);
    assert.ok(serialized.includes("CC6.1") || serialized.includes("SOC2"));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("M4: seo-schema.ts and docs/solutions obey CLAUDE.md trust-boundary constraints and list all packages", async () => {
  const { SITE_URL, SITE_STRUCTURED_DATA } = await loadWwwModule("apps/www/src/lib/seo-schema.ts");
  assert.equal(SITE_URL, "https://withnen.com");
  const schemaJson = JSON.stringify(SITE_STRUCTURED_DATA);
  for (const token of [
    "Organization",
    "WebSite",
    "SoftwareApplication",
    "NEN-PROTOCOL-V3",
    "@withnen/client",
    "@withnen/server",
    "@withnen/ai",
    "@withnen/seal",
    "@withnen/adapters",
    "@withnen/gateway",
    "withnen-seal",
    "\"price\":\"79\"",
  ]) {
    assert.ok(schemaJson.includes(token), `seo-schema.ts must include ${token}`);
  }

  for (const rel of [
    "apps/www/src/app/docs/gateway/page.mdx",
    "apps/www/src/app/solutions/hipaa-healthtech/page.tsx",
    "apps/www/src/app/solutions/pci-fintech/page.tsx",
    "apps/www/src/app/solutions/private-ai/page.tsx",
  ]) {
    const text = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
    assert.match(text, /TLS/, `${rel} must mention TLS`);
    assert.match(text, /plaintext/i, `${rel} must state endpoint plaintext trust boundary`);
    assert.equal(/compromised server sees only ciphertext/i.test(text), false);
  }

  const privateAi = fs.readFileSync(
    path.join(REPO_ROOT, "apps/www/src/app/solutions/private-ai/page.tsx"),
    "utf8",
  );
  assert.match(privateAi, /not from the model provider/i);
});

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const WWW_DIR = path.resolve(__dirname, "..");
export const REPO_ROOT = path.resolve(WWW_DIR, "../..");

const wwwRequire = createRequire(path.join(WWW_DIR, "package.json"));
const esbuild = wwwRequire("esbuild");

function resolveTsFile(basePath) {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.js`,
    `${basePath}.mjs`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
    path.join(basePath, "index.js"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

/**
 * Compile and load a TypeScript/TSX file under `apps/www` in-memory using esbuild.
 * Supports `@/*` path aliases and optional mocked built-in/external modules.
 */
export async function loadWwwModule(relPathFromRepoRoot, { mockModules = {} } = {}) {
  const absPath = path.resolve(REPO_ROOT, relPathFromRepoRoot);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Module not found: ${absPath}`);
  }

  const aliasPlugin = {
    name: "www-at-alias",
    setup(build) {
      build.onResolve({ filter: /^@\// }, (args) => {
        const sub = args.path.slice(2);
        const target = resolveTsFile(path.join(WWW_DIR, "src", sub));
        if (!target) {
          return { errors: [{ text: `Cannot resolve alias ${args.path}` }] };
        }
        return { path: target };
      });
    },
  };

  const result = await esbuild.build({
    entryPoints: [absPath],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
    packages: "external",
    jsx: "automatic",
    plugins: [aliasPlugin],
    sourcemap: "inline",
  });

  const code = result.outputFiles[0].text;
  const mod = { exports: {} };

  const customRequire = (specifier) => {
    if (Object.prototype.hasOwnProperty.call(mockModules, specifier)) {
      return mockModules[specifier];
    }
    const normalized = specifier.startsWith("node:") ? specifier.slice(5) : specifier;
    if (Object.prototype.hasOwnProperty.call(mockModules, normalized)) {
      return mockModules[normalized];
    }
    if (Object.prototype.hasOwnProperty.call(mockModules, `node:${normalized}`)) {
      return mockModules[`node:${normalized}`];
    }
    return wwwRequire(specifier);
  };

  const fn = vm.runInThisContext(
    `(function (exports, require, module, __filename, __dirname) {\n${code}\n})`,
    { filename: absPath },
  );
  fn(mod.exports, customRequire, mod, absPath, path.dirname(absPath));
  return mod.exports;
}

export function getNextServer() {
  return wwwRequire("next/server");
}

export function getWorkspaceRequire() {
  return wwwRequire;
}

export function makeNextRequest(url, init = {}) {
  const { NextRequest } = getNextServer();
  return new NextRequest(url, init);
}

export async function withEnv(overrides, fn) {
  const prev = {};
  for (const [key, value] of Object.entries(overrides)) {
    prev[key] = Object.prototype.hasOwnProperty.call(process.env, key)
      ? process.env[key]
      : undefined;
    if (value === undefined || value === null) {
      delete process.env[key];
    } else {
      process.env[key] = String(value);
    }
  }
  try {
    return await fn();
  } finally {
    for (const [key, oldVal] of Object.entries(prev)) {
      if (oldVal === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = oldVal;
      }
    }
  }
}

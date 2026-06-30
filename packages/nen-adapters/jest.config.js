const { createDefaultPreset } = require("ts-jest");

const tsJestTransformCfg = createDefaultPreset().transform;

/** @type {import("jest").Config} **/
module.exports = {
  testEnvironment: "node",
  // Restrict to *.test.ts — without this, jest's default __tests__-directory
  // matcher also picks up test-utils/helpers placed alongside the specs.
  testMatch: ["<rootDir>/src/**/*.test.ts"],
  transform: {
    ...tsJestTransformCfg,
  },
  // jest can't load the published bundler-target ESM wasm; map to the Node build.
  moduleNameMapper: {
    "^@withnen/core-crypto$": "<rootDir>/../../pkg/node/core_crypto.js",
  },
};

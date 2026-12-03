import { defineConfig } from "vitest/config";

const env = process.env;
const exclude = [
  ...(env.SECONDLINE_E2E_CHAIN === undefined ? ["e2e/testnet-smoke.e2e.ts", "e2e/v3-smoke.e2e.ts"] : ["e2e/scenario.e2e.ts", "e2e/v3-scenario.e2e.ts"]),
  ...(env.SECONDLINE_E2E_ESCROW === undefined ? ["e2e/scenario.e2e.ts"] : []),
  ...(env.SECONDLINE_E2E_ESCROW_V3 === undefined ? ["e2e/v3-scenario.e2e.ts"] : []),
];

export default defineConfig({ test: { include: ["e2e/**/*.e2e.ts"], exclude, testTimeout: 60_000, fileParallelism: false } });

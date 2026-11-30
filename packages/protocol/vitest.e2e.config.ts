import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["e2e/**/*.e2e.ts"], exclude: process.env.SECONDLINE_E2E_CHAIN === undefined ? ["e2e/testnet-smoke.e2e.ts"] : ["e2e/scenario.e2e.ts"], testTimeout: 60_000, fileParallelism: false } });

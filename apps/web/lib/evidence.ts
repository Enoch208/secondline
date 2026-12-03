import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { preflightHolds } from "./preflight";

const hex = z.string().regex(/^0x[0-9a-fA-F]+$/);

const uintString = z.string().regex(/^\d+$/);

const deploymentSchema = z.object({
  chainId: z.number().int(),
  escrow: hex,
  deployTx: hex,
  deployBlock: z.number().int(),
  deployer: hex,
  runtimeCodeKeccak: hex,
  commit: z.string(),
  compiler: z.string(),
  evmVersion: z.string(),
  nativeCap: z.string(),
  reviewPeriodSeconds: z.string(),
  gracePeriodSeconds: z.string(),
  sourceVerified: z.boolean(),
  recordedAt: z.string(),
});

const smokeSchema = z.object({
  chainId: z.number().int(),
  escrow: hex,
  orderId: z.string(),
  recordedAt: z.string(),
  steps: z.array(z.object({ step: z.string(), tx: hex })),
});

export const deploymentSchemaV3 = deploymentSchema.extend({
  optimizerRuns: z.number().int(),
  domainVersion: z.string(),
  nativeAsset: hex,
  token: hex,
  nativeCap: uintString,
  reviewPeriodSeconds: uintString,
  gracePeriodSeconds: uintString,
  tokenCap: uintString,
  resolutionPeriodSeconds: uintString,
  maxMilestones: uintString,
  explorer: z.string(),
});

export const smokeSchemaV3 = smokeSchema.extend({
  asset: hex,
  orderId: uintString,
  steps: z.array(z.object({ step: z.string(), tx: hex, gasUsed: uintString })),
});

export const preflightSchema = z
  .object({
    chainId: z.number().int(),
    token: hex,
    symbol: z.string(),
    decimals: z.number().int(),
    codeKeccak: hex,
    proxyImplementationSlotEmpty: z.boolean(),
    totalSupply: uintString,
    listingUrl: z.string().url().startsWith("https://"),
    checkedAt: z.string(),
    recipient: hex,
    transfer: z.object({ tx: hex, units: uintString, balanceAfter: uintString }).nullable(),
    passed: z.boolean(),
    recordedAt: z.string(),
  })
  .refine((record) => !record.passed || preflightHolds(record), { message: "passed is true but a check does not hold" });

export type DeploymentRecord = z.infer<typeof deploymentSchema>;
export type SmokeRecord = z.infer<typeof smokeSchema>;
export type DeploymentRecordV3 = z.infer<typeof deploymentSchemaV3>;
export type SmokeRecordV3 = z.infer<typeof smokeSchemaV3>;
export type PreflightRecord = z.infer<typeof preflightSchema>;

const roots = [join(process.cwd(), "deployments"), join(process.cwd(), "..", "..", "deployments")];

function readRecord<T>(name: string, schema: z.ZodType<T>): T | null {
  const path = roots.map((root) => join(root, name)).find((candidate) => existsSync(candidate));
  return path === undefined ? null : schema.parse(JSON.parse(readFileSync(path, "utf8")));
}

export function deploymentRecord(chainId: number): DeploymentRecord | null {
  return readRecord(`${chainId}.json`, deploymentSchema);
}

export function smokeRecord(chainId: number): SmokeRecord | null {
  return readRecord(`${chainId}-smoke.json`, smokeSchema);
}

export function deploymentRecordV3(chainId: number): DeploymentRecordV3 | null {
  return readRecord(`${chainId}-v3.json`, deploymentSchemaV3);
}

export function smokeRecordV3(chainId: number): SmokeRecordV3 | null {
  return readRecord(`${chainId}-v3-smoke.json`, smokeSchemaV3);
}

export function preflightRecord(chainId: number): PreflightRecord | null {
  return readRecord(`${chainId}-qusdc-preflight.json`, preflightSchema);
}

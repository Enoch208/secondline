import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

const hex = z.string().regex(/^0x[0-9a-fA-F]+$/);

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

export type DeploymentRecord = z.infer<typeof deploymentSchema>;
export type SmokeRecord = z.infer<typeof smokeSchema>;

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

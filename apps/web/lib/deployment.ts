import { chainById, qieMainnet, type SupportedChain } from "@secondline/protocol";
import { getAddress, type Address } from "viem";
import { z } from "zod";

export type EscrowVersion = "v2" | "v3";

export type EscrowTarget = {
  readonly version: EscrowVersion;
  readonly chain: SupportedChain;
  readonly address: Address;
  readonly fromBlock: bigint;
};

export type Deployments = {
  readonly chain: SupportedChain;
  readonly v2: EscrowTarget | null;
  readonly v3: EscrowTarget | null;
  readonly reason: string;
};

type Env = Readonly<Record<string, string | undefined>>;

const addressSchema = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/)
  .transform((value) => getAddress(value.toLowerCase()));

const blockSchema = z
  .string()
  .regex(/^\d+$/)
  .transform((value) => BigInt(value));

function resolveChain(raw: string | undefined): SupportedChain {
  if (raw === undefined || raw === "") return qieMainnet;
  return chainById(Number(raw)) ?? qieMainnet;
}

function resolveTarget(version: EscrowVersion, chain: SupportedChain, address: string | undefined, block: string | undefined): EscrowTarget | null {
  const parsed = addressSchema.safeParse(address);
  if (!parsed.success) return null;
  const fromBlock = blockSchema.safeParse(block);
  return { version, chain, address: parsed.data, fromBlock: fromBlock.success ? fromBlock.data : 0n };
}

export function resolveDeployments(env: Env): Deployments {
  const chain = resolveChain(env.NEXT_PUBLIC_CHAIN_ID);
  return {
    chain,
    v2: resolveTarget("v2", chain, env.NEXT_PUBLIC_ESCROW_ADDRESS, env.NEXT_PUBLIC_DEPLOYMENT_BLOCK),
    v3: resolveTarget("v3", chain, env.NEXT_PUBLIC_ESCROW_V3_ADDRESS, env.NEXT_PUBLIC_ESCROW_V3_BLOCK),
    reason: `The SECONDLINE escrow is not deployed on ${chain.name} yet, so funding and order actions are disabled.`,
  };
}

export const deployments = resolveDeployments({
  NEXT_PUBLIC_CHAIN_ID: process.env.NEXT_PUBLIC_CHAIN_ID,
  NEXT_PUBLIC_ESCROW_ADDRESS: process.env.NEXT_PUBLIC_ESCROW_ADDRESS,
  NEXT_PUBLIC_DEPLOYMENT_BLOCK: process.env.NEXT_PUBLIC_DEPLOYMENT_BLOCK,
  NEXT_PUBLIC_ESCROW_V3_ADDRESS: process.env.NEXT_PUBLIC_ESCROW_V3_ADDRESS,
  NEXT_PUBLIC_ESCROW_V3_BLOCK: process.env.NEXT_PUBLIC_ESCROW_V3_BLOCK,
});

export function createTarget(d: Deployments): EscrowTarget | null {
  return d.v3 ?? d.v2;
}

export function deploymentTarget(d: Deployments, version: EscrowVersion): EscrowTarget | null {
  return version === "v2" ? d.v2 : d.v3;
}

export function configuredTargets(d: Deployments): EscrowTarget[] {
  return [d.v2, d.v3].filter((target): target is EscrowTarget => target !== null);
}

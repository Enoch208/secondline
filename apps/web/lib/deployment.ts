import { chainById, qieMainnet, type SupportedChain } from "@secondline/protocol";
import { getAddress, type Address } from "viem";

export type Deployment =
  | { readonly status: "ready"; readonly chain: SupportedChain; readonly escrow: Address; readonly fromBlock: bigint }
  | { readonly status: "missing"; readonly chain: SupportedChain; readonly reason: string };

const isAddress = (value: string | undefined): value is Address =>
  value !== undefined && /^0x[0-9a-fA-F]{40}$/.test(value);

function resolveChain(raw: string | undefined): SupportedChain {
  if (raw === undefined || raw === "") return qieMainnet;
  return chainById(Number(raw)) ?? qieMainnet;
}

function resolveDeployment(): Deployment {
  const chain = resolveChain(process.env.NEXT_PUBLIC_CHAIN_ID);
  const escrow = process.env.NEXT_PUBLIC_ESCROW_ADDRESS;
  const block = process.env.NEXT_PUBLIC_DEPLOYMENT_BLOCK ?? "0";
  if (!isAddress(escrow)) {
    return {
      status: "missing",
      chain,
      reason: `The SECONDLINE escrow is not deployed on ${chain.name} yet, so funding and order actions are disabled.`,
    };
  }
  return { status: "ready", chain, escrow: getAddress(escrow.toLowerCase()), fromBlock: /^\d+$/.test(block) ? BigInt(block) : 0n };
}

export const deployment = resolveDeployment();

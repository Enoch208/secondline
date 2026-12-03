import { escrowAbi, escrowCommonAbi, escrowV3Abi, type SupportedChainId } from "@secondline/protocol";
import type { Address } from "viem";

import type { EscrowTarget } from "./deployment";

export type EscrowCall<TAbi> = { readonly address: Address; readonly chainId: SupportedChainId; readonly abi: TAbi };

export type VersionedCall =
  | { readonly version: "v2"; readonly call: EscrowCall<typeof escrowAbi> }
  | { readonly version: "v3"; readonly call: EscrowCall<typeof escrowV3Abi> };

export type EscrowCalls = { readonly common: EscrowCall<typeof escrowCommonAbi>; readonly versioned: VersionedCall };

export function escrowCalls(target: EscrowTarget): EscrowCalls {
  const address = target.address;
  const chainId = target.chain.id;
  const versioned: VersionedCall =
    target.version === "v2"
      ? { version: "v2", call: { address, chainId, abi: escrowAbi } }
      : { version: "v3", call: { address, chainId, abi: escrowV3Abi } };
  return { common: { address, chainId, abi: escrowCommonAbi }, versioned };
}

export function v2Call(versioned: VersionedCall): EscrowCall<typeof escrowAbi> {
  if (versioned.version === "v2") return versioned.call;
  throw new Error("This step uses the v2 escrow format and cannot run on the v3 escrow. Nothing was sent.");
}

export function v3Call(versioned: VersionedCall): EscrowCall<typeof escrowV3Abi> {
  if (versioned.version === "v3") return versioned.call;
  throw new Error("This step uses the v3 escrow format and cannot run on the v2 escrow. Nothing was sent.");
}

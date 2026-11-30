"use client";

import { escrowAbi } from "@secondline/protocol";
import { useReadContracts } from "wagmi";

import type { Clock } from "./actions";
import { escrow } from "./escrow";
import { useChainTime } from "./use-chain-time";

export function useClock(): Clock | null {
  const now = useChainTime();
  const call = { address: escrow?.address, abi: escrowAbi, chainId: escrow?.chainId } as const;
  const reads = useReadContracts({
    contracts: [{ ...call, functionName: "reviewPeriod" }, { ...call, functionName: "gracePeriod" }],
    allowFailure: false,
    query: { enabled: escrow !== null },
  });
  if (now === null || reads.data === undefined) return null;
  return { now, review: BigInt(reads.data[0]), grace: BigInt(reads.data[1]) };
}

"use client";

import { escrowCommonAbi, escrowV3Abi } from "@secondline/protocol";
import { useReadContract, useReadContracts } from "wagmi";

import type { Clock } from "./actions";
import { useEscrowCalls } from "./escrow-context";
import { useChainTime } from "./use-chain-time";

export function useClock(): Clock | null {
  const now = useChainTime();
  const calls = useEscrowCalls();
  const common = { address: calls?.common.address, abi: escrowCommonAbi, chainId: calls?.common.chainId } as const;
  const v3 = calls?.versioned.version === "v3" ? calls.versioned.call : undefined;
  const reads = useReadContracts({
    contracts: [{ ...common, functionName: "reviewPeriod" }, { ...common, functionName: "gracePeriod" }],
    allowFailure: false,
    query: { enabled: calls !== null },
  });
  const resolution = useReadContract({
    address: v3?.address,
    abi: escrowV3Abi,
    chainId: v3?.chainId,
    functionName: "resolutionPeriod",
    query: { enabled: v3 !== undefined },
  });
  if (now === null || reads.data === undefined || calls === null) return null;
  const periods = { now, review: BigInt(reads.data[0]), grace: BigInt(reads.data[1]) };
  if (calls.versioned.version === "v2") return { ...periods, reviewFrom: "submission", resolution: null };
  if (resolution.data === undefined) return null;
  return { ...periods, reviewFrom: "laterOfSubmissionAndDue", resolution: BigInt(resolution.data) };
}

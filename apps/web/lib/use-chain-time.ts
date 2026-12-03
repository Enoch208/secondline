"use client";

import { useBlock } from "wagmi";

import { deployments } from "./deployment";

export function useChainTime(): bigint | null {
  const block = useBlock({ chainId: deployments.chain.id, query: { refetchInterval: 15_000 } });
  return block.data?.timestamp ?? null;
}

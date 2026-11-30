"use client";

import { useBlock } from "wagmi";

import { deployment } from "./deployment";

export function useChainTime(): bigint | null {
  const block = useBlock({ chainId: deployment.chain.id, query: { refetchInterval: 15_000 } });
  return block.data?.timestamp ?? null;
}

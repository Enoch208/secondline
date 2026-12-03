"use client";

import { normalizeQieName, qieIdChainId, resolveQieName, reverseQieName } from "@secondline/protocol";
import { useQuery } from "@tanstack/react-query";
import type { Address } from "viem";
import { usePublicClient } from "wagmi";

import { deployments } from "./deployment";
import { qieIdReader } from "./qie-id";

const namesEnabled = deployments.chain.id === qieIdChainId;
const nameCacheMs = 600_000;

export type QieLookup =
  | { readonly status: "idle" }
  | { readonly status: "loading"; readonly name: string }
  | { readonly status: "found"; readonly name: string; readonly address: Address }
  | { readonly status: "missing"; readonly name: string }
  | { readonly status: "error"; readonly name: string; readonly message: string };

export function useQieName(address: Address): string | null {
  const client = usePublicClient({ chainId: qieIdChainId });
  const query = useQuery({
    queryKey: ["qie-name", address.toLowerCase()],
    queryFn: async () => (client === undefined ? null : reverseQieName(qieIdReader(client), address)),
    enabled: namesEnabled && client !== undefined,
    staleTime: nameCacheMs,
    retry: 1,
  });
  return query.data ?? null;
}

export function useQieLookup(input: string): QieLookup {
  const client = usePublicClient({ chainId: qieIdChainId });
  const name = normalizeQieName(input);
  const query = useQuery({
    queryKey: ["qie-lookup", name],
    queryFn: async () => (client === undefined || name === null ? null : resolveQieName(qieIdReader(client), name)),
    enabled: namesEnabled && client !== undefined && name !== null,
    staleTime: nameCacheMs,
    retry: 1,
  });
  if (!namesEnabled || name === null) return { status: "idle" };
  if (query.error !== null) return { status: "error", name, message: query.error.message.split("\n")[0] ?? "Lookup failed" };
  if (query.data === undefined) return { status: "loading", name };
  return query.data === null ? { status: "missing", name } : { status: "found", name, address: query.data };
}

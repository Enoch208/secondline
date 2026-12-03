"use client";

import { escrowAbi, escrowCommonAbi, escrowV3Abi } from "@secondline/protocol";
import { useReadContract, useReadContracts } from "wagmi";

import { useEscrowCalls } from "./escrow-context";
import { revertName } from "./tx-errors";
import { toMilestoneView, toOrderView, type MilestoneView, type OrderView } from "./order-model";

export type OrderState =
  | { readonly status: "unavailable" }
  | { readonly status: "loading" }
  | { readonly status: "missing" }
  | { readonly status: "error"; readonly message: string }
  | { readonly status: "ready"; readonly order: OrderView; readonly milestones: readonly MilestoneView[]; readonly refetch: () => void };

export function useOrder(orderId: bigint): OrderState {
  const calls = useEscrowCalls();
  const order = useReadContract({
    address: calls?.common.address,
    abi: escrowCommonAbi,
    chainId: calls?.common.chainId,
    functionName: "getOrder",
    args: [orderId],
    query: { enabled: calls !== null },
  });
  const count = order.data?.milestoneCount ?? 0;
  const v2 = calls?.versioned.version === "v2" ? calls.versioned.call : undefined;
  const v3 = calls?.versioned.version === "v3" ? calls.versioned.call : undefined;
  const v2Milestones = useReadContracts({
    contracts: Array.from({ length: v2 === undefined ? 0 : count }, (_, id) => ({
      address: v2?.address,
      abi: escrowAbi,
      chainId: v2?.chainId,
      functionName: "getMilestone" as const,
      args: [orderId, id] as const,
    })),
    allowFailure: false,
    query: { enabled: v2 !== undefined && count > 0 },
  });
  const v3Milestones = useReadContracts({
    contracts: Array.from({ length: v3 === undefined ? 0 : count }, (_, id) => ({
      address: v3?.address,
      abi: escrowV3Abi,
      chainId: v3?.chainId,
      functionName: "getMilestone" as const,
      args: [orderId, id] as const,
    })),
    allowFailure: false,
    query: { enabled: v3 !== undefined && count > 0 },
  });
  if (calls === null) return { status: "unavailable" };
  const escrowVersion = calls.versioned.version;
  const milestones = escrowVersion === "v2" ? v2Milestones : v3Milestones;
  const failure = order.error ?? milestones.error;
  if (revertName(failure) === "UnknownOrder") return { status: "missing" };
  if (failure !== null) return { status: "error", message: failure.message.split("\n")[0] ?? "Read failed" };
  if (order.data === undefined || (count > 0 && milestones.data === undefined)) return { status: "loading" };
  const raws: readonly unknown[] = milestones.data ?? [];
  return {
    status: "ready",
    order: toOrderView(orderId, order.data),
    milestones: raws.map((raw, id) => toMilestoneView(id, raw, escrowVersion)),
    refetch: () => {
      void order.refetch();
      void milestones.refetch();
    },
  };
}

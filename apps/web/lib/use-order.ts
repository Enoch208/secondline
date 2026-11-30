"use client";

import { escrowAbi } from "@secondline/protocol";
import { useReadContract, useReadContracts } from "wagmi";
import { escrow } from "./escrow";
import { revertName } from "./tx-errors";
import { toMilestoneView, toOrderView, type MilestoneView, type OrderView } from "./order-model";

export type OrderState =
  | { readonly status: "unavailable" }
  | { readonly status: "loading" }
  | { readonly status: "missing" }
  | { readonly status: "error"; readonly message: string }
  | { readonly status: "ready"; readonly order: OrderView; readonly milestones: readonly MilestoneView[]; readonly refetch: () => void };

export function useOrder(orderId: bigint): OrderState {
  const enabled = escrow !== null;
  const order = useReadContract({
    address: escrow?.address,
    abi: escrowAbi,
    chainId: escrow?.chainId,
    functionName: "getOrder",
    args: [orderId],
    query: { enabled },
  });
  const count = order.data?.milestoneCount ?? 0;
  const milestones = useReadContracts({
    contracts: Array.from({ length: count }, (_, id) => ({
      address: escrow?.address,
      abi: escrowAbi,
      chainId: escrow?.chainId,
      functionName: "getMilestone" as const,
      args: [orderId, id] as const,
    })),
    allowFailure: false,
    query: { enabled: enabled && count > 0 },
  });
  if (!enabled) return { status: "unavailable" };
  const failure = order.error ?? milestones.error;
  if (revertName(failure) === "UnknownOrder") return { status: "missing" };
  if (failure !== null) return { status: "error", message: failure.message.split("\n")[0] ?? "Read failed" };
  if (order.data === undefined || (count > 0 && milestones.data === undefined)) return { status: "loading" };
  return {
    status: "ready",
    order: toOrderView(orderId, order.data),
    milestones: (milestones.data ?? []).map((raw, id) => toMilestoneView(id, raw)),
    refetch: () => {
      void order.refetch();
      void milestones.refetch();
    },
  };
}

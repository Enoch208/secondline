"use client";

import Link from "next/link";
import { useState } from "react";
import type { Address, Hex } from "viem";
import { simulateContract, writeContract } from "wagmi/actions";

import { OrvButton } from "@/components/orv";
import { TxStatus } from "@/components/ui/tx-status";
import type { MilestoneAction } from "@/lib/actions";
import { checkedGas } from "@/lib/checked-gas";
import { useEscrowTarget } from "@/lib/escrow-context";
import { escrowCalls, v2Call, v3Call } from "@/lib/escrow-calls";
import type { MilestoneView, OrderView } from "@/lib/order-model";
import { disputePath, handoffPath } from "@/lib/routes";
import { useEscrowWrite } from "@/lib/use-escrow-write";

import { EvidenceForm, ReasonForm } from "./evidence-form";

type Simple = "approve" | "claim" | "refund";

const LABEL: Record<Simple, string> = { approve: "Approve and pay", claim: "Claim payment", refund: "Refund to me" };

export function MilestoneActions({ order, milestone, actions, contract, onDone }: {
  readonly order: OrderView;
  readonly milestone: MilestoneView;
  readonly actions: readonly MilestoneAction[];
  readonly contract: Address;
  readonly onDone: () => void;
}) {
  const write = useEscrowWrite();
  const version = useEscrowTarget()?.version;
  const [form, setForm] = useState<"submit" | "dispute" | null>(null);
  const id = milestone.id;

  async function simple(action: Simple) {
    const receipt = await write.run(async ({ config, target, account }) => {
      const { common, versioned } = escrowCalls(target);
      if (action === "approve") {
        const { request } = await simulateContract(config, { ...common, account, functionName: "approveMilestone", args: [order.id, id] });
        const gas = await checkedGas(config, request);
        return () => writeContract(config, { ...request, gas });
      }
      if (action === "claim") {
        const { request } = await simulateContract(config, { ...common, account, functionName: "claimUncontested", args: [order.id, id] });
        const gas = await checkedGas(config, request);
        return () => writeContract(config, { ...request, gas });
      }
      if (versioned.version === "v3") {
        const expectedVersion = milestone.version;
        if (expectedVersion === null) throw new Error("This milestone has no version on the v3 escrow. Nothing was sent.");
        const { request } = await simulateContract(config, { ...v3Call(versioned), account, functionName: "refundOpen", args: [order.id, id, expectedVersion, 0n, "0x"] });
        const gas = await checkedGas(config, request);
        return () => writeContract(config, { ...request, gas });
      }
      const { request } = await simulateContract(config, { ...v2Call(versioned), account, functionName: "refundOpen", args: [order.id, id, order.revision, 0n, "0x"] });
      const gas = await checkedGas(config, request);
      return () => writeContract(config, { ...request, gas });
    });
    if (receipt !== null) onDone();
  }

  async function commit(kind: "submit" | "dispute", hash: Hex) {
    const receipt = await write.run(async ({ config, target, account }) => {
      const { common } = escrowCalls(target);
      if (kind === "submit") {
        const { request } = await simulateContract(config, { ...common, account, functionName: "submitMilestone", args: [order.id, id, hash] });
        const gas = await checkedGas(config, request);
        return () => writeContract(config, { ...request, gas });
      }
      const { request } = await simulateContract(config, { ...common, account, functionName: "disputeMilestone", args: [order.id, id, hash] });
      const gas = await checkedGas(config, request);
      return () => writeContract(config, { ...request, gas });
    });
    if (receipt !== null) {
      setForm(null);
      onDone();
    }
  }

  function navHref(action: MilestoneAction): string | null {
    if (version === undefined) return null;
    if (action === "handoff") return handoffPath(version, order.id, id);
    return action === "resolve" ? disputePath(version, order.id, id) : null;
  }

  if (actions.length === 0) return <span className="t-micro text-orv-ink-2">No action for you</span>;
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap justify-end gap-2">
        {actions.map((action) => {
          if (action === "handoff" || action === "resolve") {
            const href = navHref(action);
            return href === null ? null : (
              <OrvButton key={action} size="sm" variant="secondary" asChild>
                <Link href={href}>{action === "handoff" ? "Hand off" : "Open dispute"}</Link>
              </OrvButton>
            );
          }
          if (action === "submit" || action === "dispute") {
            return (
              <OrvButton key={action} size="sm" variant={action === "submit" ? "primary" : "secondary"} onClick={() => setForm(form === action ? null : action)}>
                {action === "submit" ? "Submit work" : "Dispute"}
              </OrvButton>
            );
          }
          return (
            <OrvButton key={action} size="sm" pending={write.busy} onClick={() => void simple(action)}>
              {LABEL[action]}
            </OrvButton>
          );
        })}
      </div>
      {form === "submit" ? <EvidenceForm orderId={order.id} milestoneId={id} contract={contract} pending={write.busy} onCommit={(hash) => void commit("submit", hash)} /> : null}
      {form === "dispute" ? <ReasonForm pending={write.busy} onCommit={(hash) => void commit("dispute", hash)} /> : null}
      <TxStatus phase={write.phase} />
    </div>
  );
}

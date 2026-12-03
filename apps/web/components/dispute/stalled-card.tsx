"use client";

import type { Address } from "viem";
import { simulateContract, writeContract } from "wagmi/actions";

import { amountText, timeText } from "@/components/orders/status";
import { Card, OrvButton } from "@/components/orv";
import { TxStatus } from "@/components/ui/tx-status";
import { checkedGas } from "@/lib/checked-gas";
import { escrowCalls, v3Call } from "@/lib/escrow-calls";
import type { MilestoneView, OrderView } from "@/lib/order-model";
import { counterpartyOf, stalledOutcome } from "@/lib/stalled";
import { useAssetInfo } from "@/lib/use-asset-info";
import { useEscrowWrite } from "@/lib/use-escrow-write";

import { AddressRows, type AddressLine } from "./address-row";

const unsplittable = "This amount cannot be split, so the customer is refunded in full.";

export function StalledCard({ order, milestone, deadline, now, account, onDone }: {
  readonly order: OrderView;
  readonly milestone: MilestoneView;
  readonly deadline: bigint | null;
  readonly now: bigint | null;
  readonly account: Address | undefined;
  readonly onDone: () => void;
}) {
  const info = useAssetInfo(order.asset);
  const write = useEscrowWrite();
  const outcome = stalledOutcome(milestone.amount);
  const split = outcome.provider > 0n;
  const isParty = account !== undefined && counterpartyOf(order, milestone, account) !== null;
  const stalled = deadline !== null && now !== null && now >= deadline;
  const customerLine: AddressLine = { label: `Customer share (${amountText(outcome.customer, info)}) to`, address: order.customer };
  const payees = split ? [{ label: `Provider share (${amountText(outcome.provider, info)}) to`, address: milestone.assignee }, customerLine] : [customerLine];
  async function settle() {
    const receipt = await write.run(async ({ config, target, account: sender }) => {
      const { request } = await simulateContract(config, { ...v3Call(escrowCalls(target).versioned), account: sender, functionName: "settleStalledDispute", args: [order.id, milestone.id] });
      const gas = await checkedGas(config, request);
      return () => writeContract(config, { ...request, gas });
    });
    if (receipt !== null) onDone();
  }
  return (
    <Card radius={12} className="flex flex-col gap-4 p-5">
      <p className="t-label">If the resolver does not rule</p>
      {deadline === null || now === null ? (
        <p className="text-[13px] text-orv-ink-2">Reading the resolution window…</p>
      ) : stalled ? (
        <>
          <p className="t-micro text-orv-ink-2">{`The resolver did not rule by ${timeText(deadline)}. The customer or the current provider can now settle this milestone without the resolver.`}</p>
          <p className="text-[13px]">
            {split
              ? `Provider receives ${amountText(outcome.provider, info)}, customer receives ${amountText(outcome.customer, info)} (half, rounded down to the provider)`
              : `${unsplittable} Customer receives ${amountText(outcome.customer, info)}.`}
          </p>
          <AddressRows rows={payees} />
          {isParty ? (
            <div className="flex flex-col items-start gap-2">
              <OrvButton size="sm" disabled={write.blocker !== null} pending={write.busy} onClick={() => void settle()}>Settle stalled dispute</OrvButton>
              {write.blocker !== null ? <span className="t-micro text-orv-ink-2">{write.blocker}</span> : null}
              <TxStatus phase={write.phase} />
            </div>
          ) : (
            <p className="t-micro text-orv-ink-2">Only the customer or the current provider can settle it.</p>
          )}
        </>
      ) : (
        <p className="text-[13px]">
          {split
            ? `The resolver can still rule until ${timeText(deadline)}. After that, the customer or the current provider can settle it half and half, rounded down to the provider.`
            : `The resolver can still rule until ${timeText(deadline)}. After that, the customer or the current provider can settle it without the resolver. ${unsplittable}`}
        </p>
      )}
    </Card>
  );
}

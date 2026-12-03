"use client";

import { commitment, randomSalt } from "@secondline/protocol";
import { useState } from "react";
import { simulateContract, writeContract } from "wagmi/actions";

import { amountText } from "@/components/orders/status";
import { Card, OrvButton } from "@/components/orv";
import { Field, TextArea } from "@/components/ui/field";
import { TxStatus } from "@/components/ui/tx-status";
import { checkedGas } from "@/lib/checked-gas";
import { downloadJson } from "@/lib/download";
import { escrowCalls } from "@/lib/escrow-calls";
import type { MilestoneView, OrderView } from "@/lib/order-model";
import { useAssetInfo } from "@/lib/use-asset-info";
import { useEscrowWrite } from "@/lib/use-escrow-write";

export function splitFromPercent(amount: bigint, percent: number): bigint {
  const clamped = BigInt(Math.max(0, Math.min(100, Math.round(percent))));
  return (amount * clamped) / 100n;
}

export function ResolverCard({ order, milestone, onDone }: { readonly order: OrderView; readonly milestone: MilestoneView; readonly onDone: () => void }) {
  const info = useAssetInfo(order.asset);
  const write = useEscrowWrite();
  const [percent, setPercent] = useState(50);
  const [note, setNote] = useState("");
  const [salt] = useState(randomSalt);
  const providerAmount = splitFromPercent(milestone.amount, percent);
  async function resolve() {
    const resolution = { schema: "secondline.resolution/1", orderId: order.id.toString(), milestoneId: milestone.id, providerAmount: providerAmount.toString(), note: note.trim(), salt };
    downloadJson(`secondline-resolution-${order.id}-m${milestone.id + 1}.json`, resolution);
    const receipt = await write.run(async ({ config, target, account }) => {
      const { request } = await simulateContract(config, { ...escrowCalls(target).common, account, functionName: "resolveDispute", args: [order.id, milestone.id, providerAmount, commitment(resolution)] });
      const gas = await checkedGas(config, request);
      return () => writeContract(config, { ...request, gas });
    });
    if (receipt !== null) onDone();
  }
  return (
    <Card radius={12} className="flex flex-col gap-4 p-5">
      <p className="t-label">Resolver decision</p>
      <Field label={`Provider share: ${percent}%`} hint="The rest returns to the customer. You can only split this disputed milestone.">
        <input type="range" min={0} max={100} value={percent} onChange={(e) => setPercent(Number(e.target.value))} className="accent-[hsl(var(--primary))]" />
      </Field>
      <div className="grid grid-cols-2 gap-3 text-[13px]">
        <div className="orv-sq orv-sq-12 bg-background p-3"><p className="text-orv-ink-2">Provider receives</p><p className="tnum mt-1 text-[20px] font-medium">{amountText(providerAmount, info)}</p></div>
        <div className="orv-sq orv-sq-12 bg-background p-3"><p className="text-orv-ink-2">Customer receives</p><p className="tnum mt-1 text-[20px] font-medium">{amountText(milestone.amount - providerAmount, info)}</p></div>
      </div>
      <Field label="Reasoning" hint="Saved to a resolution file you share with both parties. Only its hash goes on chain.">
        <TextArea value={note} onChange={(e) => setNote(e.target.value)} maxLength={4000} />
      </Field>
      <div className="flex flex-col items-start gap-2">
        <OrvButton size="sm" disabled={note.trim() === "" || write.blocker !== null} pending={write.busy} onClick={() => void resolve()}>Record decision</OrvButton>
        {write.blocker !== null ? <span className="t-micro text-orv-ink-2">{write.blocker}</span> : null}
        <TxStatus phase={write.phase} />
      </div>
    </Card>
  );
}

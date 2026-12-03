"use client";

import { simulateContract, writeContract } from "wagmi/actions";

import { Card, OrvButton } from "@/components/orv";
import { TxStatus } from "@/components/ui/tx-status";
import type { OrderAction } from "@/lib/actions";
import { checkedGas } from "@/lib/checked-gas";
import { escrowCalls } from "@/lib/escrow-calls";
import type { OrderView } from "@/lib/order-model";
import { useEscrowWrite } from "@/lib/use-escrow-write";

import { timeText } from "../orders/status";

export function OrderActions({ order, actions, onDone }: { readonly order: OrderView; readonly actions: readonly OrderAction[]; readonly onDone: () => void }) {
  const write = useEscrowWrite();
  if (order.status !== "PendingAcceptance") return null;
  async function act(action: OrderAction) {
    const receipt = await write.run(async ({ config, target, account }) => {
      const { common } = escrowCalls(target);
      if (action === "accept") {
        const { request } = await simulateContract(config, { ...common, account, functionName: "acceptOrder", args: [order.id] });
        const gas = await checkedGas(config, request);
        return () => writeContract(config, { ...request, gas });
      }
      const { request } = await simulateContract(config, { ...common, account, functionName: "cancelUnaccepted", args: [order.id] });
      const gas = await checkedGas(config, request);
      return () => writeContract(config, { ...request, gas });
    });
    if (receipt !== null) onDone();
  }
  return (
    <Card radius={12} className="flex flex-wrap items-center justify-between gap-3 p-5">
      <div className="max-w-[560px]">
        <p className="t-label">Waiting for the provider to accept</p>
        <p className="t-micro mt-1 text-orv-ink-2">
          The provider should review the private terms package before accepting by {timeText(order.acceptBy)}. Until then the customer can cancel and recover the full deposit.
        </p>
      </div>
      <div className="flex flex-col items-end gap-2">
        <div className="flex gap-2">
          {actions.includes("accept") ? <OrvButton size="sm" pending={write.busy} onClick={() => void act("accept")}>Accept order</OrvButton> : null}
          {actions.includes("cancel") ? <OrvButton size="sm" variant="secondary" pending={write.busy} onClick={() => void act("cancel")}>Cancel and refund</OrvButton> : null}
        </div>
        <TxStatus phase={write.phase} />
      </div>
    </Card>
  );
}

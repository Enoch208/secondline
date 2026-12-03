"use client";

import { escrowCommonAbi, formatAmount } from "@secondline/protocol";
import Link from "next/link";
import { useState } from "react";
import { parseEventLogs } from "viem";
import { simulateContract, writeContract } from "wagmi/actions";

import { Card, OrvButton } from "@/components/orv";
import { TABLE, TBODY, THEAD_ROW } from "@/components/pages/PageHeader";
import { Tile } from "@/components/pages/Tile";
import { timeText } from "@/components/orders/status";
import { TxStatus } from "@/components/ui/tx-status";
import { checkedGas } from "@/lib/checked-gas";
import { downloadJson } from "@/lib/download";
import { escrowCalls } from "@/lib/escrow-calls";
import { durationText } from "@/lib/duration";
import { useEscrowTarget } from "@/lib/escrow-context";
import { orderPath } from "@/lib/routes";
import { useEscrowWrite } from "@/lib/use-escrow-write";

import type { Checked } from "./draft";


export function ReviewStep({ checked, symbol, decimals, reviewSeconds, graceSeconds }: {
  readonly checked: Checked;
  readonly symbol: string;
  readonly decimals: number;
  readonly reviewSeconds: bigint;
  readonly graceSeconds: bigint;
}) {
  const write = useEscrowWrite();
  const target = useEscrowTarget();
  const [saved, setSaved] = useState(false);
  const [orderId, setOrderId] = useState<bigint | null>(null);
  const ready = checked.ready;
  const blocked = write.blocker ?? (ready === null ? Object.values(checked.errors)[0] ?? "Complete the earlier steps." : saved ? null : "Download the terms package first. The provider needs it to accept.");

  async function fund() {
    if (ready === null) return;
    const receipt = await write.run(async ({ config, target, account }) => {
      const { request } = await simulateContract(config, { ...escrowCalls(target).common, account, functionName: "createOrder", args: [ready.args], value: checked.total });
      const gas = await checkedGas(config, request);
      return () => writeContract(config, { ...request, gas });
    });
    const created = receipt === null ? undefined : parseEventLogs({ abi: escrowCommonAbi, logs: receipt.logs, eventName: "OrderCreated" })[0];
    if (created !== undefined) setOrderId(created.args.orderId);
  }

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Funding" className="grid grid-cols-4 gap-3 max-[1199.98px]:grid-cols-2">
        <Tile accent label="You fund now" value={formatAmount(checked.total, decimals, symbol)} sub="Exact total, held by the contract" />
        <Tile label="Milestones" value={String(ready?.args.milestones.length ?? 0)} sub="Each settles at most once" />
        <Tile label="Review window" value={durationText(reviewSeconds)} sub="To approve or dispute a submission" />
        <Tile label="Overdue grace" value={durationText(graceSeconds)} sub="After a due date, before recovery" />
      </section>
      {ready === null ? null : (
        <Card radius={12} className="overflow-x-auto p-0">
          <table className={TABLE}>
            <thead>
              <tr className={THEAD_ROW}>
                <th scope="col">Milestone</th>
                <th scope="col" className="text-right">Amount</th>
                <th scope="col">Due</th>
                <th scope="col">Scope commitment</th>
              </tr>
            </thead>
            <tbody className={TBODY}>
              {ready.terms.milestones.map((m) => (
                <tr key={m.id}>
                  <td className="font-medium">M{m.id + 1} · {m.scope.title}</td>
                  <td className="text-right">{formatAmount(BigInt(m.amount), decimals, symbol)}</td>
                  <td className="text-orv-ink-2">{timeText(BigInt(m.dueAt))}</td>
                  <td className="font-mono text-[12px] text-orv-ink-2">{m.scopeHash.slice(0, 14)}…</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Card radius={12} className="flex flex-col gap-3 p-5">
        <p className="t-label">Before you fund</p>
        <p className="text-[13px] leading-[1.5] text-orv-ink-2">
          Pilot software, not audited. Gas is paid separately in QIE. An unreachable resolver can lock a disputed milestone until you and the provider settle mutually. The terms file holds your private scope: share it with the provider directly, never publicly.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <OrvButton size="sm" variant="secondary" disabled={ready === null} onClick={() => { if (ready !== null) { downloadJson(`secondline-terms-${ready.args.termsHash.slice(2, 10)}.json`, ready.terms); setSaved(true); } }}>
            {saved ? "Terms package saved" : "Download terms package"}
          </OrvButton>
          <OrvButton size="sm" disabled={blocked !== null || orderId !== null} pending={write.busy} onClick={() => void fund()}>
            Fund {formatAmount(checked.total, decimals, symbol)}
          </OrvButton>
          {orderId === null || target === null ? null : (
            <OrvButton size="sm" variant="secondary" asChild>
              <Link href={orderPath(target.version, orderId)}>Open order #{orderId.toString()}</Link>
            </OrvButton>
          )}
        </div>
        {blocked === null || orderId !== null ? null : <p className="t-micro text-orv-ink-2">{blocked}</p>}
        <TxStatus phase={write.phase} />
      </Card>
    </div>
  );
}

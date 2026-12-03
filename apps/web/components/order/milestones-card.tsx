"use client";

import { milestoneLabel } from "@secondline/protocol";
import type { Address } from "viem";

import { Card } from "@/components/orv";
import { TABLE, TBODY, THEAD_ROW } from "@/components/pages/PageHeader";
import { shortHex } from "@/components/ui/mono";
import { QieName } from "@/components/ui/qie-name";
import { milestoneActions, type Clock } from "@/lib/actions";
import type { MilestoneView, OrderView } from "@/lib/order-model";
import { useAssetInfo } from "@/lib/use-asset-info";

import { amountText, MilestoneChip, timeText } from "../orders/status";
import { MilestoneActions } from "./milestone-actions";

const zero = /^0x0+$/;

export function MilestonesCard({ order, milestones, account, clock, clockError, contract, onDone }: {
  readonly order: OrderView;
  readonly milestones: readonly MilestoneView[];
  readonly account: Address | undefined;
  readonly clock: Clock | null;
  readonly clockError: string | null;
  readonly contract: Address;
  readonly onDone: () => void;
}) {
  const info = useAssetInfo(order.asset);
  return (
    <Card radius={12} className="overflow-x-auto p-0">
      <table className={TABLE}>
        <thead>
          <tr className={THEAD_ROW}>
            <th scope="col">Milestone</th>
            <th scope="col">Assignee</th>
            <th scope="col" className="text-right">Amount</th>
            <th scope="col">Due</th>
            <th scope="col">Status</th>
            <th scope="col">Evidence</th>
            <th scope="col" className="text-right">Action</th>
          </tr>
        </thead>
        <tbody className={TBODY}>
          {milestones.map((milestone) => (
            <tr key={milestone.id} className="align-top">
              <td className="font-mono font-medium">{milestoneLabel(milestone.id)}</td>
              <td className="font-mono text-[12px]" title={milestone.assignee}>
                <span className="flex flex-wrap items-center gap-1.5">{shortHex(milestone.assignee)}<QieName address={milestone.assignee} /></span>
              </td>
              <td className="text-right">{amountText(milestone.amount, info)}</td>
              <td className="text-orv-ink-2">{timeText(milestone.dueAt)}</td>
              <td><MilestoneChip status={milestone.status} /></td>
              <td className="font-mono text-[12px] text-orv-ink-2" title={milestone.evidenceHash}>
                {zero.test(milestone.evidenceHash) ? "—" : shortHex(milestone.evidenceHash, 8, 4)}
              </td>
              <td className="text-right">
                {clock === null ? (
                  <span className="t-micro text-orv-ink-2">{clockError === null ? "Reading chain time…" : "Unavailable, see the timing error above."}</span>
                ) : (
                  <MilestoneActions order={order} milestone={milestone} contract={contract} actions={milestoneActions(order, milestone, account, clock)} onDone={onDone} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

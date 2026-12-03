"use client";

import { explorerTx } from "@secondline/protocol";
import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";

import { Card } from "@/components/orv";
import { deployments } from "@/lib/deployment";
import { useEscrowTarget } from "@/lib/escrow-context";
import { orderTimeline } from "@/lib/logs";

const NAMES: Record<string, string> = {
  OrderCreated: "Order created and funded",
  OrderAccepted: "Provider accepted",
  OrderCancelled: "Cancelled before acceptance",
  MilestoneSubmitted: "Work submitted",
  MilestoneDisputed: "Submission disputed",
  MilestoneSettled: "Milestone settled",
  MilestoneReassigned: "Milestone reassigned",
  OrderMigrated: "Handoff executed",
  MilestoneRefunded: "Milestone refunded",
  OrderClosed: "Order closed",
  CreditAllocated: "Credit allocated",
};

export function Timeline({ orderId, version }: { readonly orderId: bigint; readonly version: string }) {
  const target = useEscrowTarget();
  const client = usePublicClient({ chainId: deployments.chain.id });
  const query = useQuery({
    queryKey: ["timeline", deployments.chain.id, target?.address, orderId.toString(), version],
    enabled: target !== null && client !== undefined,
    queryFn: () => (target !== null && client !== undefined ? orderTimeline(client, target, orderId) : Promise.resolve([])),
  });
  return (
    <Card radius={12} className="p-5">
      <p className="t-label">History</p>
      <p className="t-micro mt-1 text-orv-ink-2">Reconstructed from contract events. Current state above is read directly from the contract.</p>
      {query.isError ? <p role="alert" className="mt-3 text-[13px] text-orv-danger">Could not read events. The current state above is still authoritative.</p> : null}
      {query.isPending ? <div className="mt-3 h-16 animate-pulse rounded-lg bg-orv-ink-4 motion-reduce:animate-none" /> : null}
      <ol className="mt-4 flex flex-col">
        {query.data?.map((entry) => {
          const url = explorerTx(deployments.chain, entry.transactionHash);
          return (
            <li key={entry.key} className="flex items-center gap-3 border-t border-border py-2 text-[13px] first:border-t-0">
              <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />
              <span className="min-w-0 flex-1 truncate">{NAMES[entry.name] ?? entry.name}</span>
              {entry.revision === null ? null : <span className="font-mono text-[12px] text-orv-ink-2">rev {entry.revision.toString()}</span>}
              <a href={url} target="_blank" rel="noreferrer" className="font-mono text-[12px] text-primary hover:underline">
                #{entry.blockNumber.toString()}
              </a>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

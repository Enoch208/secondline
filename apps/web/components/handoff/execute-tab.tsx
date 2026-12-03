"use client";

import { parseSignedQuote, quoteSigners, type SignedQuote } from "@secondline/protocol";
import { useEffect, useState } from "react";
import type { Address } from "viem";
import { simulateContract, writeContract } from "wagmi/actions";

import { Banner } from "@/components/orders/notice";
import { amountText } from "@/components/orders/status";
import { Card, OrvButton } from "@/components/orv";
import { TxStatus } from "@/components/ui/tx-status";
import type { Clock } from "@/lib/actions";
import { checkedGas } from "@/lib/checked-gas";
import { escrowCalls, v2Call } from "@/lib/escrow-calls";
import type { MilestoneView, OrderView } from "@/lib/order-model";
import { useEscrowWrite } from "@/lib/use-escrow-write";
import { useAssetInfo } from "@/lib/use-asset-info";
import { checkQuote } from "@/lib/verify-quote";

import { JsonImport } from "./json-import";
import { QuotePreview } from "./quote-preview";

export function ExecuteTab({ order, milestones, contract, chainId, clock, onDone }: {
  readonly order: OrderView; readonly milestones: readonly MilestoneView[]; readonly contract: Address; readonly chainId: number; readonly clock: Clock | null; readonly onDone: () => void;
}) {
  const write = useEscrowWrite();
  const info = useAssetInfo(order.asset);
  const [quote, setQuote] = useState<SignedQuote | null>(null);
  const [signatureProblems, setSignatureProblems] = useState<string[]>([]);
  useEffect(() => {
    if (quote === null) return;
    void quoteSigners(quote).then(({ replacement, outgoing }) => {
      const issues: string[] = [];
      if (replacement.toLowerCase() !== quote.migration.replacement.toLowerCase()) issues.push("The replacement signature is not from the named replacement.");
      if (outgoing !== null && outgoing.toLowerCase() !== quote.migration.outgoing.toLowerCase()) issues.push("The outgoing signature is not from the current assignee.");
      setSignatureProblems(issues);
    });
  }, [quote]);
  const check = quote === null || clock === null ? null : checkQuote(quote, order, milestones, { chainId, contract, clock });
  const missingConsent = check !== null && quote !== null && check.needsOutgoing && quote.outgoingSig === null;
  const problems = [...(check?.problems ?? []), ...signatureProblems, ...(missingConsent ? ["This work is not overdue yet, so the outgoing provider must co-sign first."] : [])];

  async function execute() {
    if (quote === null) return;
    const receipt = await write.run(async ({ config, target, account }) => {
      const { request } = await simulateContract(config, { ...v2Call(escrowCalls(target).versioned), account, functionName: "migrate", args: [quote.migration, quote.items, quote.replacementSig, quote.outgoingSig ?? "0x"] });
      const gas = await checkedGas(config, request);
      return () => writeContract(config, { ...request, gas });
    });
    if (receipt !== null) onDone();
  }

  return (
    <Card radius={12} className="flex flex-col gap-5 p-5">
      <JsonImport label="Signed quote" hint="Checked against the live order before anything is sent." parse={parseSignedQuote} onParsed={(value) => { setQuote(value); write.reset(); }} />
      {quote !== null ? <QuotePreview quote={quote} order={order} /> : null}
      {problems.map((problem) => <Banner key={problem} tone="danger">{problem}</Banner>)}
      {check !== null && problems.length === 0 ? (
        <p className="text-[13px] leading-[1.5]">
          Same order, revision {order.revision.toString()} → {(order.revision + 1n).toString()}. {amountText(check.savings, info)} returns to you as a withdrawable credit. {check.needsOutgoing ? "Consented delegation." : "Overdue recovery: no outgoing signature needed."}
        </p>
      ) : null}
      <div className="flex flex-col items-start gap-2">
        <OrvButton size="sm" disabled={quote === null || check === null || problems.length > 0 || write.blocker !== null} pending={write.busy} onClick={() => void execute()}>
          Execute handoff
        </OrvButton>
        {write.blocker !== null ? <span className="t-micro text-orv-ink-2">{write.blocker}</span> : null}
        <TxStatus phase={write.phase} />
      </div>
    </Card>
  );
}

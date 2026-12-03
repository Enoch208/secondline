"use client";

import { useEffect, useState } from "react";
import type { Address, Hash } from "viem";
import { simulateContract, writeContract } from "wagmi/actions";

import { Banner } from "@/components/orders/notice";
import { amountText } from "@/components/orders/status";
import { Card, OrvButton } from "@/components/orv";
import { TxStatus } from "@/components/ui/tx-status";
import type { Clock } from "@/lib/actions";
import { anyQuoteSigners, checkAnyQuote, parseAnyQuote, type AnyQuote } from "@/lib/any-quote";
import { checkedGas } from "@/lib/checked-gas";
import type { EscrowVersion } from "@/lib/deployment";
import { escrowCalls, v2Call, v3Call } from "@/lib/escrow-calls";
import type { MilestoneView, OrderView } from "@/lib/order-model";
import { useEscrowWrite, type PrepareContext } from "@/lib/use-escrow-write";
import { useAssetInfo } from "@/lib/use-asset-info";

import { JsonImport } from "./json-import";
import { QuotePreview } from "./quote-preview";

async function prepareMigrate({ config, target, account }: PrepareContext, quote: AnyQuote): Promise<() => Promise<Hash>> {
  const versioned = escrowCalls(target).versioned;
  if (quote.schema === 2) {
    const signed = quote.quote;
    const { request } = await simulateContract(config, { ...v3Call(versioned), account, functionName: "migrate", args: [signed.migration, signed.replacementSig, signed.outgoingSig ?? "0x"] });
    const gas = await checkedGas(config, request);
    return () => writeContract(config, { ...request, gas });
  }
  const signed = quote.quote;
  const { request } = await simulateContract(config, { ...v2Call(versioned), account, functionName: "migrate", args: [signed.migration, signed.items, signed.replacementSig, signed.outgoingSig ?? "0x"] });
  const gas = await checkedGas(config, request);
  return () => writeContract(config, { ...request, gas });
}

export function ExecuteTab({ order, milestones, contract, chainId, version, clock, onDone }: {
  readonly order: OrderView; readonly milestones: readonly MilestoneView[]; readonly contract: Address; readonly chainId: number; readonly version: EscrowVersion; readonly clock: Clock | null; readonly onDone: () => void;
}) {
  const write = useEscrowWrite();
  const info = useAssetInfo(order.asset);
  const [quote, setQuote] = useState<AnyQuote | null>(null);
  const [signatureProblems, setSignatureProblems] = useState<string[]>([]);
  useEffect(() => {
    if (quote === null) return;
    const migration = quote.quote.migration;
    void anyQuoteSigners(quote).then(({ replacement, outgoing }) => {
      const issues: string[] = [];
      if (replacement.toLowerCase() !== migration.replacement.toLowerCase()) issues.push("The replacement signature is not from the named replacement.");
      if (outgoing !== null && outgoing.toLowerCase() !== migration.outgoing.toLowerCase()) issues.push("The outgoing signature is not from the current assignee.");
      setSignatureProblems(issues);
    });
  }, [quote]);
  const check = quote === null || clock === null ? null : checkAnyQuote(quote, order, milestones, { chainId, contract, clock, version });
  const missingConsent = check !== null && quote !== null && check.needsOutgoing && quote.quote.outgoingSig === null;
  const problems = [...(check?.problems ?? []), ...signatureProblems, ...(missingConsent ? ["This work is not overdue yet, so the outgoing provider must co-sign first."] : [])];

  async function execute() {
    if (quote === null) return;
    const receipt = await write.run((context) => prepareMigrate(context, quote));
    if (receipt !== null) onDone();
  }

  return (
    <Card radius={12} className="flex flex-col gap-5 p-5">
      <JsonImport label="Signed quote" hint="Checked against the live order before anything is sent." parse={parseAnyQuote} onParsed={(value) => { setQuote(value); write.reset(); }} />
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

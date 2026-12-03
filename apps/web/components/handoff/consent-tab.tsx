"use client";

import { useEffect, useState } from "react";
import type { Address } from "viem";
import { useConnection, useSignTypedData } from "wagmi";

import { Banner } from "@/components/orders/notice";
import { timeText } from "@/components/orders/status";
import { Card, OrvButton } from "@/components/orv";
import { QieName } from "@/components/ui/qie-name";
import type { Clock } from "@/lib/actions";
import { anyQuoteSigners, parseAnyQuote, serializeAnyQuote, signMigration, withOutgoingSig, type AnyQuote } from "@/lib/any-quote";
import { planConsent } from "@/lib/consent";
import type { EscrowVersion } from "@/lib/deployment";
import { downloadJson } from "@/lib/download";
import type { MilestoneView, OrderView } from "@/lib/order-model";
import { useWriteBlocker } from "@/lib/use-escrow-write";

import { JsonImport } from "./json-import";
import { QuotePreview } from "./quote-preview";

export function ConsentTab({ order, milestones, contract, chainId, version, clock }: {
  readonly order: OrderView; readonly milestones: readonly MilestoneView[]; readonly contract: Address; readonly chainId: number; readonly version: EscrowVersion; readonly clock: Clock | null;
}) {
  const connection = useConnection();
  const blocker = useWriteBlocker();
  const sign = useSignTypedData();
  const [quote, setQuote] = useState<AnyQuote | null>(null);
  const [signatureProblem, setSignatureProblem] = useState<string | null>(null);
  useEffect(() => {
    if (quote === null) return;
    void anyQuoteSigners(quote).then(({ replacement }) =>
      setSignatureProblem(replacement.toLowerCase() === quote.quote.migration.replacement.toLowerCase() ? null : "The replacement signature does not match the named replacement."),
    );
  }, [quote]);
  const plan = quote === null || clock === null ? null : planConsent(quote, order, milestones, { chainId, contract, clock, version });
  const problems = [...(plan?.problems ?? []), ...(signatureProblem === null ? [] : [signatureProblem])];
  const migration = quote?.quote.migration;
  const isOutgoing = migration !== undefined && connection.address !== undefined && connection.address.toLowerCase() === migration.outgoing.toLowerCase();
  const signing = plan?.signing ?? null;
  return (
    <Card radius={12} className="flex flex-col gap-5 p-5">
      <p className="text-[13px] leading-[1.5] text-orv-ink-2">
        For delegation before the overdue cutoff, the outgoing provider signs the same quote. Once you sign, the customer can move this work away from you. Work you already submitted can never be moved.
      </p>
      <JsonImport label="Signed quote from the replacement" hint="Checked against this order before you can sign." parse={parseAnyQuote} onParsed={(value) => { setQuote(value); setSignatureProblem(null); }} />
      {problems.map((problem) => <Banner key={problem} tone="danger">{problem}</Banner>)}
      {quote !== null && migration !== undefined && signing !== null && problems.length === 0 ? (
        <>
          <dl className="grid grid-cols-[120px_1fr] gap-x-3 gap-y-1.5 text-[13px] max-[809.98px]:grid-cols-1">
            <dt className="text-orv-ink-2">Order</dt>
            <dd>#{order.id.toString()}{quote.schema === 1 ? ` · revision ${quote.quote.migration.revision.toString()}` : null}</dd>
            <dt className="text-orv-ink-2">Outgoing (you)</dt>
            <dd className="flex flex-wrap items-center gap-1.5 break-all font-mono text-[12px]">{migration.outgoing}<QieName address={migration.outgoing} /></dd>
            <dt className="text-orv-ink-2">Replacement</dt>
            <dd className="flex flex-wrap items-center gap-1.5 break-all font-mono text-[12px]">{migration.replacement}<QieName address={migration.replacement} /></dd>
            <dt className="text-orv-ink-2">Quote expires</dt>
            <dd>{timeText(migration.expiry)}</dd>
          </dl>
          <QuotePreview quote={quote} order={order} />
          {!isOutgoing ? <Banner tone="warning">Connect the outgoing provider's wallet to co-sign.</Banner> : null}
          <div className="flex flex-wrap items-center gap-2">
            <OrvButton
              size="sm"
              disabled={!isOutgoing || blocker !== null}
              pending={sign.isPending}
              onClick={() =>
                void signMigration(sign, signing).then((outgoingSig) =>
                  downloadJson(`secondline-quote-${order.id}-rev${order.revision}-consented.json`, serializeAnyQuote(withOutgoingSig(quote, outgoingSig))),
                )
              }
            >
              Co-sign handoff
            </OrvButton>
            {sign.error !== null ? <span className="t-micro text-orv-danger">{sign.error.message.split("\n")[0]}</span> : null}
          </div>
        </>
      ) : null}
    </Card>
  );
}

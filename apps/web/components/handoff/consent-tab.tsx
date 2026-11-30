"use client";

import { migrationTypedData, parseSignedQuote, quoteSigners, serializeQuote, type SignedQuote } from "@secondline/protocol";
import { useEffect, useState } from "react";
import { useConnection, useSignTypedData } from "wagmi";

import { Banner } from "@/components/orders/notice";
import { Card, OrvButton } from "@/components/orv";
import { downloadJson } from "@/lib/download";
import type { OrderView } from "@/lib/order-model";
import { useWriteBlocker } from "@/lib/use-escrow-write";

import { JsonImport } from "./json-import";
import { QuotePreview } from "./quote-preview";

export function ConsentTab({ order }: { readonly order: OrderView }) {
  const connection = useConnection();
  const blocker = useWriteBlocker();
  const sign = useSignTypedData();
  const [quote, setQuote] = useState<SignedQuote | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (quote === null) return;
    void quoteSigners(quote).then(({ replacement }) =>
      setProblem(replacement.toLowerCase() === quote.migration.replacement.toLowerCase() ? null : "The replacement signature does not match the named replacement."),
    );
  }, [quote]);
  const isOutgoing = quote !== null && connection.address !== undefined && connection.address.toLowerCase() === quote.migration.outgoing.toLowerCase();
  return (
    <Card radius={12} className="flex flex-col gap-5 p-5">
      <p className="text-[13px] leading-[1.5] text-orv-ink-2">
        For delegation before the overdue cutoff, the outgoing provider signs the same quote. Once you sign, the customer can move this work away from you. Work you already submitted can never be moved.
      </p>
      <JsonImport label="Signed quote from the replacement" hint="Signatures are checked in your browser." parse={parseSignedQuote} onParsed={(value) => setQuote(value)} />
      {problem !== null ? <Banner tone="danger">{problem}</Banner> : null}
      {quote !== null && problem === null ? (
        <>
          <QuotePreview quote={quote} order={order} />
          {!isOutgoing ? <Banner tone="warning">Connect the outgoing provider's wallet to co-sign.</Banner> : null}
          <div className="flex flex-wrap items-center gap-2">
            <OrvButton
              size="sm"
              disabled={!isOutgoing || blocker !== null}
              pending={sign.isPending}
              onClick={() =>
                void sign.mutateAsync(migrationTypedData(quote.chainId, quote.contract, quote.migration)).then((outgoingSig) =>
                  downloadJson(`secondline-quote-${order.id}-rev${order.revision}-consented.json`, serializeQuote({ ...quote, outgoingSig })),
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

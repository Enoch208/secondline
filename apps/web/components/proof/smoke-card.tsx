import { chainById, explorerTx } from "@secondline/protocol";

import { Card, Chip } from "@/components/orv";
import type { SmokeRecord } from "@/lib/evidence";

type Props = { readonly record: SmokeRecord; readonly title?: string };

export function SmokeCard({ record, title }: Props) {
  const chain = chainById(record.chainId);
  return (
    <Card radius={12} className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="t-label">{title ?? "Handoff smoke run"} · order #{record.orderId}</p>
        <Chip tone="neutral" dot>Demonstration</Chip>
      </div>
      <p className="t-micro mt-1 text-orv-ink-2">
        Run on {chain?.name ?? `chain ${record.chainId}`} between project-controlled wallets on {record.recordedAt.slice(0, 10)}. It proves the contract works on this chain; it is not customer usage.
      </p>
      <ol className="mt-3 flex flex-col">
        {record.steps.map((entry, index) => {
          const url = chain === undefined ? undefined : explorerTx(chain, entry.tx);
          return (
            <li key={entry.tx} className="flex items-center gap-3 border-t border-border py-2 text-[13px] first:border-t-0">
              <span className="tnum w-5 font-mono text-[12px] text-orv-ink-2">{index + 1}</span>
              <span className="min-w-0 flex-1">{entry.step}</span>
              {url === undefined ? (
                <span className="font-mono text-[12px]">{entry.tx.slice(0, 10)}…</span>
              ) : (
                <a href={url} target="_blank" rel="noreferrer" className="font-mono text-[12px] text-primary hover:underline">{entry.tx.slice(0, 10)}…{entry.tx.slice(-4)}</a>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

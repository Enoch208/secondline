import { formatAmount } from "@secondline/protocol";

import { Card } from "@/components/orv";
import { TABLE, TBODY, THEAD_ROW } from "@/components/pages/PageHeader";
import { Tile } from "@/components/pages/Tile";
import { timeText } from "@/components/orders/status";
import type { AssetInfo } from "@/lib/assets";
import { fundingDisclosure } from "@/lib/disclosure";
import { durationText } from "@/lib/duration";
import { useEscrowTarget } from "@/lib/escrow-context";

import type { Checked } from "./draft";
import { FundingActions } from "./funding-actions";
import { ReviewParties } from "./review-parties";

export function ReviewStep({ checked, asset, reviewSeconds, graceSeconds, resolutionSeconds }: {
  readonly checked: Checked;
  readonly asset: AssetInfo;
  readonly reviewSeconds: bigint | null;
  readonly graceSeconds: bigint | null;
  readonly resolutionSeconds: bigint | null;
}) {
  const target = useEscrowTarget();
  const ready = checked.ready;
  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Funding" className="grid grid-cols-4 gap-3 max-[1199.98px]:grid-cols-2">
        <Tile accent label="You fund now" value={formatAmount(checked.total, asset.decimals, asset.symbol)} sub="Exact total, held by the contract" />
        <Tile label="Milestones" value={String(ready?.args.milestones.length ?? 0)} sub="Each settles at most once" />
        <Tile label="Review window" value={reviewSeconds === null ? "Reading…" : durationText(reviewSeconds)} sub="To approve or dispute a submission" />
        <Tile label="Overdue grace" value={graceSeconds === null ? "Reading…" : durationText(graceSeconds)} sub="After a due date, before recovery" />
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
                  <td className="text-right">{formatAmount(BigInt(m.amount), asset.decimals, asset.symbol)}</td>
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
          {fundingDisclosure(target?.version ?? "v2", resolutionSeconds)}
        </p>
        {ready === null ? null : <ReviewParties provider={ready.args.provider} resolver={ready.args.resolver} />}
        <FundingActions checked={checked} asset={asset} />
      </Card>
    </div>
  );
}

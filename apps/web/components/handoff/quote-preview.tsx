import { milestoneLabel, type SignedQuote } from "@secondline/protocol";

import { Card } from "@/components/orv";
import { TABLE, TBODY, THEAD_ROW } from "@/components/pages/PageHeader";
import { shortHex } from "@/components/ui/mono";
import type { OrderView } from "@/lib/order-model";
import { useAssetInfo } from "@/lib/use-asset-info";

import { amountText, timeText } from "../orders/status";

export function QuotePreview({ quote, order }: { readonly quote: SignedQuote; readonly order: OrderView }) {
  const info = useAssetInfo(order.asset);
  return (
    <Card radius={12} className="overflow-x-auto p-0">
      <table className={TABLE}>
        <thead>
          <tr className={THEAD_ROW}>
            <th scope="col">Milestone</th>
            <th scope="col">Assignee</th>
            <th scope="col" className="text-right">Budget</th>
            <th scope="col">Deadline</th>
          </tr>
        </thead>
        <tbody className={TBODY}>
          {quote.items.map((item) => (
            <tr key={item.id}>
              <td className="font-mono font-medium">{milestoneLabel(item.id)}</td>
              <td className="font-mono text-[12px]">{shortHex(quote.migration.outgoing)} → {shortHex(quote.migration.replacement)}</td>
              <td className="text-right">{amountText(item.oldAmount, info)} → {amountText(item.newAmount, info)}</td>
              <td className="text-orv-ink-2">{timeText(item.oldDueAt)} → {timeText(item.newDueAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

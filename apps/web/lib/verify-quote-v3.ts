import type { SignedQuoteV3 } from "@secondline/protocol";

import type { MilestoneView, OrderView } from "./order-model";
import { checkQuoteWith, type QuoteCheck, type QuoteContext } from "./verify-quote";

export function checkQuoteV3(quote: SignedQuoteV3, order: OrderView, milestones: readonly MilestoneView[], context: QuoteContext): QuoteCheck {
  return checkQuoteWith(quote, quote.migration.items, order, milestones, context, {
    orderProblem: null,
    itemProblem: (item, current) =>
      current.version === item.version
        ? null
        : `M${item.id + 1} changed since this quote was signed (version ${item.version} → ${current.version ?? "unknown"}). Ask for a fresh quote.`,
  });
}

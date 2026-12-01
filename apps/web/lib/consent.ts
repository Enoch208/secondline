import { migrationTypedData, type SignedQuote } from "@secondline/protocol";
import type { Address } from "viem";

import type { Clock } from "./actions";
import type { MilestoneView, OrderView } from "./order-model";
import { checkQuote } from "./verify-quote";

export type ConsentPlan = {
  readonly problems: readonly string[];
  readonly typedData: ReturnType<typeof migrationTypedData>;
};

export function planConsent(
  quote: SignedQuote,
  order: OrderView,
  milestones: readonly MilestoneView[],
  context: { readonly chainId: number; readonly contract: Address; readonly clock: Clock },
): ConsentPlan {
  return {
    problems: checkQuote(quote, order, milestones, context).problems,
    typedData: migrationTypedData(context.chainId, context.contract, quote.migration),
  };
}

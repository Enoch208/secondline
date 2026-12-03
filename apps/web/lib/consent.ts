import { migrationTypedData, migrationV3TypedData } from "@secondline/protocol";

import { checkAnyQuote, type AnyQuote, type MigrationSigning, type VersionedQuoteContext } from "./any-quote";
import type { MilestoneView, OrderView } from "./order-model";

export type ConsentPlan = {
  readonly problems: readonly string[];
  readonly signing: MigrationSigning | null;
};

function consentSigning(quote: AnyQuote, context: VersionedQuoteContext): MigrationSigning | null {
  if (quote.schema === 1 && context.version === "v2") return { schema: 1, typedData: migrationTypedData(context.chainId, context.contract, quote.quote.migration) };
  if (quote.schema === 2 && context.version === "v3") return { schema: 2, typedData: migrationV3TypedData(context.chainId, context.contract, quote.quote.migration) };
  return null;
}

export function planConsent(
  quote: AnyQuote,
  order: OrderView,
  milestones: readonly MilestoneView[],
  context: VersionedQuoteContext,
): ConsentPlan {
  return {
    problems: checkAnyQuote(quote, order, milestones, context).problems,
    signing: consentSigning(quote, context),
  };
}

import type { MigrationItem, SignedQuote } from "@secondline/protocol";
import { zeroHash, type Address, type Hex } from "viem";

import type { Clock } from "./actions";
import type { MilestoneView, OrderView } from "./order-model";

export type QuoteCheck = { readonly problems: readonly string[]; readonly needsOutgoing: boolean; readonly savings: bigint };

export type QuoteContext = { readonly chainId: number; readonly contract: Address; readonly clock: Clock };

export type QuoteTerms = {
  readonly chainId: number;
  readonly contract: Address;
  readonly migration: {
    readonly orderId: bigint;
    readonly outgoing: Address;
    readonly replacement: Address;
    readonly asset: Address;
    readonly termsHash: Hex;
    readonly handoffHash: Hex;
    readonly expiry: bigint;
  };
};

export type QuoteRules<T> = {
  readonly orderProblem: string | null;
  readonly itemProblem: (item: T, current: MilestoneView) => string | null;
};

export const maxQuoteHours = 168;
const clockSkewSeconds = 3_600n;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const strictlyIncreasing = (items: readonly MigrationItem[]) => items.every((item, index) => index === 0 || item.id > (items[index - 1]?.id ?? -1));

export function checkQuoteWith<T extends MigrationItem>(
  quote: QuoteTerms,
  items: readonly T[],
  order: OrderView,
  milestones: readonly MilestoneView[],
  context: QuoteContext,
  rules: QuoteRules<T>,
): QuoteCheck {
  const problems: string[] = [];
  const m = quote.migration;
  if (quote.chainId !== context.chainId || !same(quote.contract, context.contract)) problems.push("The quote was signed for a different chain or contract.");
  if (m.orderId !== order.id) problems.push("The quote is for a different order.");
  if (rules.orderProblem !== null) problems.push(rules.orderProblem);
  if (m.termsHash !== order.termsHash) problems.push("The quote binds different order terms.");
  if (!same(m.asset, order.asset)) problems.push("The quote names a different settlement asset.");
  if (m.expiry <= context.clock.now) problems.push("The quote has expired.");
  if (m.expiry > context.clock.now + BigInt(maxQuoteHours) * 3_600n + clockSkewSeconds) problems.push("The quote stays valid for more than 7 days. Ask for a shorter one.");
  if (same(m.replacement, order.customer) || same(m.replacement, order.resolver) || same(m.replacement, m.outgoing)) problems.push("The replacement must differ from the customer, resolver and outgoing provider.");
  if (m.handoffHash === zeroHash) problems.push("The quote has no handoff package digest.");
  if (!strictlyIncreasing(items)) problems.push("Milestone ids must be strictly increasing.");
  let needsOutgoing = false;
  let savings = 0n;
  const seen = new Set<number>();
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    const current = milestones[item.id];
    if (current === undefined) {
      problems.push(`M${item.id + 1} does not exist on this order.`);
      continue;
    }
    if (current.status !== "Open") problems.push(`M${item.id + 1} is ${current.status}. Only open, unsubmitted work can move.`);
    const itemProblem = rules.itemProblem(item, current);
    if (itemProblem !== null) problems.push(itemProblem);
    if (!same(current.assignee, m.outgoing)) problems.push(`M${item.id + 1} is no longer assigned to the outgoing provider.`);
    if (current.amount !== item.oldAmount || current.dueAt !== item.oldDueAt) problems.push(`M${item.id + 1} amount or deadline changed since the quote.`);
    if (item.newAmount <= 0n || item.newAmount > item.oldAmount) problems.push(`M${item.id + 1} new amount must be above zero and not above the old budget.`);
    if (item.newDueAt <= context.clock.now) problems.push(`M${item.id + 1} new deadline is already past.`);
    if (context.clock.now < current.dueAt + context.clock.grace) needsOutgoing = true;
    savings += item.oldAmount > item.newAmount ? item.oldAmount - item.newAmount : 0n;
  }
  return { problems, needsOutgoing, savings };
}

export function checkQuote(quote: SignedQuote, order: OrderView, milestones: readonly MilestoneView[], context: QuoteContext): QuoteCheck {
  const m = quote.migration;
  return checkQuoteWith(quote, quote.items, order, milestones, context, {
    orderProblem: m.revision === order.revision ? null : `The order changed since this quote was signed (revision ${m.revision} → ${order.revision}). Ask for a fresh quote.`,
    itemProblem: () => null,
  });
}

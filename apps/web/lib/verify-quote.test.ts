import type { SignedQuote } from "@secondline/protocol";
import { zeroHash, type Address, type Hex } from "viem";
import { describe, expect, it } from "vitest";

import type { Clock } from "./actions";
import type { MilestoneView, OrderView } from "./order-model";
import { checkQuote } from "./verify-quote";

const customer: Address = "0x00000000000000000000000000000000000000c1";
const outgoing: Address = "0x00000000000000000000000000000000000000a1";
const replacement: Address = "0x00000000000000000000000000000000000000b1";
const resolver: Address = "0x00000000000000000000000000000000000000e1";
const stranger: Address = "0x00000000000000000000000000000000000000d1";
const escrow: Address = "0x087780141702e87917bC1606dbEa341654a7D527";
const native: Address = "0x0000000000000000000000000000000000000000";
const handoffHash: Hex = "0x4444444444444444444444444444444444444444444444444444444444444444";
const otherTerms: Hex = "0x5555555555555555555555555555555555555555555555555555555555555555";

const order: OrderView = {
  id: 5n, customer, originalProvider: outgoing, resolver, asset: native,
  funded: 200n, remaining: 200n, providerAllocated: 0n, customerRefundAllocated: 0n, acceptBy: 500n, revision: 3n,
  milestoneCount: 2, terminalCount: 0, termsHash: zeroHash, status: "Active",
};

const milestone = (id: number, overrides: Partial<MilestoneView> = {}): MilestoneView => ({
  id, assignee: outgoing, amount: 100n, dueAt: 2_000n, submittedAt: 0n, version: null, disputedAt: null,
  scopeHash: zeroHash, evidenceHash: zeroHash, status: "Open", ...overrides,
});

const clock: Clock = { now: 1_000n, review: 172_800n, grace: 86_400n, reviewFrom: "submission", resolution: null };
const context = { chainId: 1990, contract: escrow, clock };

const quote = (items: SignedQuote["items"], overrides: Partial<SignedQuote["migration"]> = {}): SignedQuote => ({
  chainId: 1990, contract: escrow,
  migration: { orderId: 5n, revision: 3n, outgoing, replacement, asset: native, itemsHash: zeroHash, termsHash: zeroHash, handoffHash, expiry: 5_000n, ...overrides },
  items, replacementSig: "0x00", outgoingSig: null,
});

const item = (id: number, newAmount = 90n) => ({ id, oldAmount: 100n, oldDueAt: 2_000n, newAmount, newDueAt: 9_000n });

describe("the v2 quote check keeps its messages and their order", () => {
  it("lists every problem of a quote that trips many checks, in order", () => {
    const broken: SignedQuote = {
      ...quote(
        [{ id: 0, oldAmount: 90n, oldDueAt: 2_000n, newAmount: 0n, newDueAt: 500n }, item(1, 150n), item(5)],
        { orderId: 9n, revision: 2n, replacement: customer, asset: stranger, termsHash: otherTerms, expiry: 1_000n },
      ),
      chainId: 1983,
    };
    const live = [milestone(0, { status: "Submitted", assignee: stranger }), milestone(1)];
    expect(checkQuote(broken, order, live, context)).toEqual({
      problems: [
        "The quote was signed for a different chain or contract.",
        "The quote is for a different order.",
        "The order changed since this quote was signed (revision 2 → 3). Ask for a fresh quote.",
        "The quote binds different order terms.",
        "The quote names a different settlement asset.",
        "The quote has expired.",
        "The replacement must differ from the customer, resolver and outgoing provider.",
        "M1 is Submitted. Only open, unsubmitted work can move.",
        "M1 is no longer assigned to the outgoing provider.",
        "M1 amount or deadline changed since the quote.",
        "M1 new amount must be above zero and not above the old budget.",
        "M1 new deadline is already past.",
        "M2 new amount must be above zero and not above the old budget.",
        "M6 does not exist on this order.",
      ],
      needsOutgoing: true,
      savings: 90n,
    });
  });
});

describe("v2 quotes the contract always rejects are refused before signing", () => {
  const live = [milestone(0), milestone(1)];

  it("refuses milestone ids that are not strictly increasing", () => {
    expect(checkQuote(quote([item(1), item(0)]), order, live, context).problems).toEqual(["Milestone ids must be strictly increasing."]);
  });

  it("counts a repeated milestone once", () => {
    expect(checkQuote(quote([item(0), item(0)]), order, live, context)).toEqual({ problems: ["Milestone ids must be strictly increasing."], needsOutgoing: true, savings: 10n });
  });

  it("refuses a quote without a handoff package digest", () => {
    expect(checkQuote(quote([item(0)], { handoffHash: zeroHash }), order, live, context).problems).toEqual(["The quote has no handoff package digest."]);
  });
});

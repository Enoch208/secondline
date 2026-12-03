import type { SignedQuote } from "@secondline/protocol";
import { zeroHash, type Address } from "viem";
import { describe, expect, it } from "vitest";

import type { Clock } from "./actions";
import { planConsent } from "./consent";
import type { MilestoneView, OrderView } from "./order-model";
import { checkQuote } from "./verify-quote";

const customer: Address = "0x00000000000000000000000000000000000000c1";
const outgoing: Address = "0x00000000000000000000000000000000000000a1";
const replacement: Address = "0x00000000000000000000000000000000000000b1";
const resolver: Address = "0x00000000000000000000000000000000000000e1";
const escrow: Address = "0x087780141702e87917bC1606dbEa341654a7D527";
const native: Address = "0x0000000000000000000000000000000000000000";

const order: OrderView = {
  id: 5n, customer, originalProvider: outgoing, resolver, asset: native,
  funded: 100n, remaining: 100n, providerAllocated: 0n, customerRefundAllocated: 0n, acceptBy: 500n, revision: 3n,
  milestoneCount: 1, terminalCount: 0, termsHash: zeroHash, status: "Active",
};

const milestones: readonly MilestoneView[] = [
  { id: 0, assignee: outgoing, amount: 100n, dueAt: 2_000n, submittedAt: 0n, version: null, disputedAt: null, scopeHash: zeroHash, evidenceHash: zeroHash, status: "Open" },
];

const clock: Clock = { now: 1_000n, review: 172_800n, grace: 86_400n, reviewFrom: "submission", resolution: null };
const context = { chainId: 1990, contract: escrow, clock };

const quote = (overrides: { orderId?: bigint; chainId?: number; contract?: Address; expiry?: bigint } = {}): SignedQuote => ({
  chainId: overrides.chainId ?? 1990,
  contract: overrides.contract ?? escrow,
  migration: {
    orderId: overrides.orderId ?? 5n, revision: 3n, outgoing, replacement, asset: native,
    itemsHash: zeroHash, termsHash: zeroHash, handoffHash: zeroHash, expiry: overrides.expiry ?? 5_000n,
  },
  items: [{ id: 0, oldAmount: 100n, oldDueAt: 2_000n, newAmount: 90n, newDueAt: 9_000n }],
  replacementSig: "0x00",
  outgoingSig: null,
});

describe("the outgoing provider only co-signs a quote for the order on screen", () => {
  it("accepts a quote that matches the order, chain and contract", () => {
    expect(planConsent(quote(), order, milestones, context).problems).toEqual([]);
  });

  it("refuses a quote for another order", () => {
    expect(planConsent(quote({ orderId: 9n }), order, milestones, context).problems).toContain("The quote is for a different order.");
  });

  it("signs over the deployment's domain, never the one written in the file", () => {
    const foreign: Address = "0x00000000000000000000000000000000000000ff";
    const plan = planConsent(quote({ chainId: 1983, contract: foreign }), order, milestones, context);
    expect(plan.problems).toContain("The quote was signed for a different chain or contract.");
    expect(plan.typedData.domain.chainId).toBe(1990);
    expect(plan.typedData.domain.verifyingContract).toBe(escrow);
  });
});

describe("quotes cannot stay valid for longer than the app ever issues", () => {
  it("refuses a quote that stays valid for more than seven days", () => {
    const eightDays = clock.now + 8n * 24n * 3_600n;
    expect(checkQuote(quote({ expiry: eightDays }), order, milestones, context).problems).toContain("The quote stays valid for more than 7 days. Ask for a shorter one.");
  });

  it("accepts a quote that expires within seven days", () => {
    const sevenDays = clock.now + 7n * 24n * 3_600n;
    expect(checkQuote(quote({ expiry: sevenDays }), order, milestones, context).problems).toEqual([]);
  });
});

import { migrationV3Types, type SignedQuote, type SignedQuoteV3 } from "@secondline/protocol";
import { zeroHash, type Address, type Hex } from "viem";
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
const foreign: Address = "0x00000000000000000000000000000000000000ff";
const native: Address = "0x0000000000000000000000000000000000000000";
const handoffHash: Hex = "0x4444444444444444444444444444444444444444444444444444444444444444";

const order: OrderView = {
  id: 5n, customer, originalProvider: outgoing, resolver, asset: native,
  funded: 100n, remaining: 100n, providerAllocated: 0n, customerRefundAllocated: 0n, acceptBy: 500n, revision: 3n,
  milestoneCount: 1, terminalCount: 0, termsHash: zeroHash, status: "Active",
};

const milestones: readonly MilestoneView[] = [
  { id: 0, assignee: outgoing, amount: 100n, dueAt: 2_000n, submittedAt: 0n, version: null, disputedAt: null, scopeHash: zeroHash, evidenceHash: zeroHash, status: "Open" },
];

const v3Milestones: readonly MilestoneView[] = [
  { id: 0, assignee: outgoing, amount: 100n, dueAt: 2_000n, submittedAt: 0n, version: 3n, disputedAt: 0n, scopeHash: zeroHash, evidenceHash: zeroHash, status: "Open" },
];

const clock: Clock = { now: 1_000n, review: 172_800n, grace: 86_400n, reviewFrom: "submission", resolution: null };
const context = { chainId: 1990, contract: escrow, clock, version: "v2" as const };
const v3Context = { ...context, clock: { ...clock, reviewFrom: "laterOfSubmissionAndDue" as const, resolution: 1_209_600n }, version: "v3" as const };

const quote = (overrides: { orderId?: bigint; chainId?: number; contract?: Address; expiry?: bigint } = {}): SignedQuote => ({
  chainId: overrides.chainId ?? 1990,
  contract: overrides.contract ?? escrow,
  migration: {
    orderId: overrides.orderId ?? 5n, revision: 3n, outgoing, replacement, asset: native,
    itemsHash: zeroHash, termsHash: zeroHash, handoffHash, expiry: overrides.expiry ?? 5_000n,
  },
  items: [{ id: 0, oldAmount: 100n, oldDueAt: 2_000n, newAmount: 90n, newDueAt: 9_000n }],
  replacementSig: "0x00",
  outgoingSig: null,
});

const quoteV3 = (overrides: { chainId?: number; contract?: Address } = {}): SignedQuoteV3 => ({
  chainId: overrides.chainId ?? 1990,
  contract: overrides.contract ?? escrow,
  migration: {
    orderId: 5n, outgoing, replacement, asset: native,
    items: [{ id: 0, version: 3n, oldAmount: 100n, oldDueAt: 2_000n, newAmount: 90n, newDueAt: 9_000n }],
    termsHash: zeroHash, handoffHash, expiry: 5_000n,
  },
  replacementSig: "0x00",
  outgoingSig: null,
});

describe("the outgoing provider only co-signs a quote for the order on screen", () => {
  it("accepts a quote that matches the order, chain and contract", () => {
    expect(planConsent({ schema: 1, quote: quote() }, order, milestones, context).problems).toEqual([]);
  });

  it("refuses a quote for another order", () => {
    expect(planConsent({ schema: 1, quote: quote({ orderId: 9n }) }, order, milestones, context).problems).toContain("The quote is for a different order.");
  });

  it("signs over the deployment's domain, never the one written in the file", () => {
    const plan = planConsent({ schema: 1, quote: quote({ chainId: 1983, contract: foreign }) }, order, milestones, context);
    expect(plan.problems).toContain("The quote was signed for a different chain or contract.");
    expect(plan.signing?.typedData.domain).toEqual({ name: "SECONDLINE", version: "2", chainId: 1990, verifyingContract: escrow });
  });
});

describe("on a v3 order the outgoing provider co-signs the v3 migration", () => {
  it("accepts a v3 quote that matches the live milestone versions", () => {
    const plan = planConsent({ schema: 2, quote: quoteV3() }, order, v3Milestones, v3Context);
    expect(plan.problems).toEqual([]);
    expect(plan.signing?.typedData.types).toBe(migrationV3Types);
    expect(plan.signing?.typedData.message).toEqual(quoteV3().migration);
  });

  it("signs the v3 domain with the deployment's address, never the file's", () => {
    const plan = planConsent({ schema: 2, quote: quoteV3({ chainId: 1983, contract: foreign }) }, order, v3Milestones, v3Context);
    expect(plan.problems).toContain("The quote was signed for a different chain or contract.");
    expect(plan.signing?.typedData.domain).toEqual({ name: "SECONDLINE", version: "3", chainId: 1990, verifyingContract: escrow });
  });

  it("refuses a v2 quote on a v3 order and offers nothing to sign", () => {
    expect(planConsent({ schema: 1, quote: quote() }, order, v3Milestones, v3Context)).toEqual({
      problems: ["This quote was made for a SECONDLINE v2 order. Ask for a quote on this v3 order."],
      signing: null,
    });
  });

  it("refuses a v3 quote on a v2 order and offers nothing to sign", () => {
    expect(planConsent({ schema: 2, quote: quoteV3() }, order, milestones, context)).toEqual({
      problems: ["This quote was made for a SECONDLINE v3 order. Ask for a quote on this v2 order."],
      signing: null,
    });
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

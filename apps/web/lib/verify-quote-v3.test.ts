import { itemsHash, serializeQuote, serializeQuoteV3, type MigrationItem, type SignedQuote, type SignedQuoteV3 } from "@secondline/protocol";
import { zeroHash, type Address, type Hex } from "viem";
import { describe, expect, it } from "vitest";

import type { Clock } from "./actions";
import { parseAnyQuote, quoteVersionProblem } from "./any-quote";
import type { MilestoneView, OrderView } from "./order-model";
import { checkQuoteV3 } from "./verify-quote-v3";

const customer: Address = "0x00000000000000000000000000000000000000c1";
const outgoing: Address = "0x00000000000000000000000000000000000000a1";
const replacement: Address = "0x00000000000000000000000000000000000000b1";
const resolver: Address = "0x00000000000000000000000000000000000000e1";
const stranger: Address = "0x00000000000000000000000000000000000000d1";
const escrow: Address = "0x087780141702e87917bC1606dbEa341654a7D527";
const native: Address = "0x0000000000000000000000000000000000000000";
const handoffHash: Hex = "0x4444444444444444444444444444444444444444444444444444444444444444";

const order: OrderView = {
  id: 5n, customer, originalProvider: outgoing, resolver, asset: native,
  funded: 200n, remaining: 200n, providerAllocated: 0n, customerRefundAllocated: 0n, acceptBy: 500n, revision: 3n,
  milestoneCount: 2, terminalCount: 0, termsHash: zeroHash, status: "Active",
};

const milestone = (id: number, overrides: Partial<MilestoneView> = {}): MilestoneView => ({
  id, assignee: outgoing, amount: 100n, dueAt: 2_000n, submittedAt: 0n, version: 3n, disputedAt: 0n,
  scopeHash: zeroHash, evidenceHash: zeroHash, status: "Open", ...overrides,
});

const milestones: readonly MilestoneView[] = [milestone(0), milestone(1)];
const clock: Clock = { now: 1_000n, review: 172_800n, grace: 86_400n, reviewFrom: "laterOfSubmissionAndDue", resolution: 1_209_600n };
const context = { chainId: 1990, contract: escrow, clock };

const v3Item = (id: number) => ({ id, version: 3n, oldAmount: 100n, oldDueAt: 2_000n, newAmount: 90n, newDueAt: 9_000n });

const quoteV3 = (overrides: { expiry?: bigint; chainId?: number; items?: SignedQuoteV3["migration"]["items"]; handoffHash?: Hex } = {}): SignedQuoteV3 => ({
  chainId: overrides.chainId ?? 1990,
  contract: escrow,
  migration: {
    orderId: 5n, outgoing, replacement, asset: native,
    items: overrides.items ?? [v3Item(0)],
    termsHash: zeroHash, handoffHash: overrides.handoffHash ?? handoffHash, expiry: overrides.expiry ?? 5_000n,
  },
  replacementSig: "0x00",
  outgoingSig: null,
});

const v1Items: readonly MigrationItem[] = [{ id: 0, oldAmount: 100n, oldDueAt: 2_000n, newAmount: 90n, newDueAt: 9_000n }];
const quoteV1: SignedQuote = {
  chainId: 1990, contract: escrow,
  migration: { orderId: 5n, revision: 3n, outgoing, replacement, asset: native, itemsHash: itemsHash(v1Items), termsHash: zeroHash, handoffHash, expiry: 5_000n },
  items: v1Items,
  replacementSig: "0x00",
  outgoingSig: null,
};

describe("v3 quotes are checked per milestone version, not per order revision", () => {
  it("accepts a quote that matches the live milestones", () => {
    expect(checkQuoteV3(quoteV3(), order, milestones, context)).toEqual({ problems: [], needsOutgoing: true, savings: 10n });
  });

  it("ignores a change to another milestone and the order revision it bumped", () => {
    const moved = { ...order, revision: 9n };
    const changed = [milestone(0), milestone(1, { version: 8n, status: "Submitted", assignee: stranger })];
    expect(checkQuoteV3(quoteV3(), moved, changed, context).problems).toEqual([]);
  });

  it("names the milestone whose version moved since signing", () => {
    const changed = [milestone(0, { version: 4n }), milestone(1)];
    expect(checkQuoteV3(quoteV3(), order, changed, context).problems).toEqual(["M1 changed since this quote was signed (version 3 → 4). Ask for a fresh quote."]);
  });

  it("refuses a quote that stays valid for more than seven days", () => {
    const eightDays = clock.now + 8n * 24n * 3_600n;
    expect(checkQuoteV3(quoteV3({ expiry: eightDays }), order, milestones, context).problems).toEqual(["The quote stays valid for more than 7 days. Ask for a shorter one."]);
  });

  it("keeps the v2 checks for chain, assignee and overdue recovery", () => {
    expect(checkQuoteV3(quoteV3({ chainId: 1983 }), order, milestones, context).problems).toContain("The quote was signed for a different chain or contract.");
    const reassigned = [milestone(0, { assignee: stranger }), milestone(1)];
    expect(checkQuoteV3(quoteV3(), order, reassigned, context).problems).toContain("M1 is no longer assigned to the outgoing provider.");
    const overdue = { ...context, clock: { ...clock, now: 2_000n + clock.grace } };
    expect(checkQuoteV3(quoteV3({ expiry: 90_000n }), order, milestones, overdue).needsOutgoing).toBe(false);
  });

  it("refuses milestone ids that are not strictly increasing and counts a repeat once", () => {
    expect(checkQuoteV3(quoteV3({ items: [v3Item(1), v3Item(0)] }), order, milestones, context).problems).toEqual(["Milestone ids must be strictly increasing."]);
    expect(checkQuoteV3(quoteV3({ items: [v3Item(0), v3Item(0)] }), order, milestones, context)).toEqual({ problems: ["Milestone ids must be strictly increasing."], needsOutgoing: true, savings: 10n });
  });

  it("refuses a quote without a handoff package digest", () => {
    expect(checkQuoteV3(quoteV3({ handoffHash: zeroHash }), order, milestones, context).problems).toEqual(["The quote has no handoff package digest."]);
  });
});

describe("a quote file only runs on the escrow version it was made for", () => {
  it("refuses a v2 quote on a v3 order", () => {
    expect(quoteVersionProblem({ schema: 1, quote: quoteV1 }, "v3")).toBe("This quote was made for a SECONDLINE v2 order. Ask for a quote on this v3 order.");
  });

  it("refuses a v3 quote on a v2 order", () => {
    expect(quoteVersionProblem({ schema: 2, quote: quoteV3() }, "v2")).toBe("This quote was made for a SECONDLINE v3 order. Ask for a quote on this v2 order.");
  });

  it("accepts each quote on its own version", () => {
    expect(quoteVersionProblem({ schema: 1, quote: quoteV1 }, "v2")).toBeNull();
    expect(quoteVersionProblem({ schema: 2, quote: quoteV3() }, "v3")).toBeNull();
  });
});

describe("quote files are read by their own schema", () => {
  it("reads quote/1 and quote/2 files", () => {
    expect(parseAnyQuote(JSON.stringify(serializeQuote(quoteV1)))).toMatchObject({ schema: 1, quote: { migration: { revision: 3n } } });
    expect(parseAnyQuote(JSON.stringify(serializeQuoteV3(quoteV3())))).toEqual({ schema: 2, quote: quoteV3() });
  });

  it("answers in one sentence when the file is not a quote", () => {
    for (const text of ["{not json", "{}", '{"schema":"secondline.handoff/1"}']) {
      expect(() => parseAnyQuote(text)).toThrow(new Error("This file is not a SECONDLINE quote."));
    }
  });

  it("answers in one sentence when a quote file is damaged", () => {
    const damaged = new Error("This quote file is damaged or incomplete.");
    const v3 = serializeQuoteV3(quoteV3());
    expect(() => parseAnyQuote(JSON.stringify({ ...v3, schema: "secondline.quote/1" }))).toThrow(damaged);
    expect(() => parseAnyQuote(JSON.stringify({ ...v3, migration: { ...v3.migration, items: [] } }))).toThrow(damaged);
    const v1 = serializeQuote(quoteV1);
    expect(() => parseAnyQuote(JSON.stringify({ ...v1, items: [{ ...v1.items[0]!, newAmount: "1" }] }))).toThrow(damaged);
  });
});

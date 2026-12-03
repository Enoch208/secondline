import { serializeSettlement, serializeSettlementV3, type SignedSettlementV3 } from "@secondline/protocol";
import { zeroHash, type Address, type Hex } from "viem";
import { describe, expect, it } from "vitest";

import type { MilestoneView, OrderView } from "./order-model";
import { importProblem, parseSettlementV3File, settlementDomainProblem, settlementProblem, stalledOutcome } from "./stalled";

const customer: Address = "0x00000000000000000000000000000000000000c1";
const provider: Address = "0x00000000000000000000000000000000000000a1";
const resolver: Address = "0x00000000000000000000000000000000000000e1";
const stranger: Address = "0x00000000000000000000000000000000000000d1";
const replacement: Address = "0x00000000000000000000000000000000000000b1";
const escrow: Address = "0x087780141702e87917bC1606dbEa341654a7D527";
const native: Address = "0x0000000000000000000000000000000000000000";
const qusdc: Address = "0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5";
const resolutionHash: Hex = "0x5555555555555555555555555555555555555555555555555555555555555555";

const order: OrderView = {
  id: 7n, customer, originalProvider: provider, resolver, asset: native,
  funded: 300n, remaining: 300n, providerAllocated: 0n, customerRefundAllocated: 0n, acceptBy: 500n, revision: 4n,
  milestoneCount: 2, terminalCount: 0, termsHash: zeroHash, status: "Active",
};

const milestone: MilestoneView = {
  id: 1, assignee: provider, amount: 100n, dueAt: 2_000n, submittedAt: 1_500n, version: 2n, disputedAt: 1_600n,
  scopeHash: zeroHash, evidenceHash: zeroHash, status: "Disputed",
};

const settlement = { orderId: 7n, milestoneId: 1, version: 2n, asset: native, providerAmount: 40n, resolutionHash, expiry: 90_000n };

const signed = (overrides: Partial<SignedSettlementV3["settlement"]> = {}, chainId = 1990, contract = escrow): SignedSettlementV3 => ({
  schema: "secondline.settlement/2",
  chainId,
  contract,
  settlement: { ...settlement, ...overrides },
  signature: "0x00",
});

const now = 10_000n;

describe("a stalled dispute splits in half, rounded down to the provider", () => {
  it("splits even, odd and single-unit amounts like the contract", () => {
    expect(stalledOutcome(10n)).toEqual({ provider: 5n, customer: 5n });
    expect(stalledOutcome(7n)).toEqual({ provider: 3n, customer: 4n });
    expect(stalledOutcome(1n)).toEqual({ provider: 0n, customer: 1n });
  });
});

describe("a v3 mutual settlement is checked before anyone can execute it", () => {
  it("accepts a settlement the provider signed when the customer executes", () => {
    expect(settlementProblem(signed(), order, milestone, provider, customer, now)).toBeNull();
  });

  it("accepts a settlement the customer signed when the provider executes", () => {
    expect(settlementProblem(signed(), order, milestone, customer, provider, now)).toBeNull();
  });

  it("rejects a signer that is not the counterparty", () => {
    const message = "This settlement was not signed by the other party on this milestone.";
    expect(settlementProblem(signed(), order, milestone, stranger, customer, now)).toBe(message);
    expect(settlementProblem(signed(), order, milestone, customer, customer, now)).toBe(message);
    expect(settlementProblem(signed(), order, milestone, resolver, provider, now)).toBe(message);
  });

  it("rejects a caller who is neither the customer nor the current provider", () => {
    expect(settlementProblem(signed(), order, milestone, provider, resolver, now)).toBe("Only the customer or the current provider on this milestone can settle it.");
    expect(settlementProblem(signed(), order, milestone, provider, stranger, now)).toBe("Only the customer or the current provider on this milestone can settle it.");
  });

  it("rejects a settlement for another order or milestone", () => {
    expect(settlementProblem(signed({ orderId: 8n }), order, milestone, provider, customer, now)).toBe("This settlement is for another order or milestone.");
    expect(settlementProblem(signed({ milestoneId: 0 }), order, milestone, provider, customer, now)).toBe("This settlement is for another order or milestone.");
  });

  it("rejects a version that is not the milestone's current version", () => {
    expect(settlementProblem(signed({ version: 1n }), order, milestone, provider, customer, now)).toBe("The milestone changed since this settlement was signed. Ask for a fresh one.");
  });

  it("rejects an expired settlement from the expiry second on", () => {
    expect(settlementProblem(signed({ expiry: now }), order, milestone, provider, customer, now)).toBe("This settlement has expired. Ask for a fresh one.");
    expect(settlementProblem(signed({ expiry: now + 1n }), order, milestone, provider, customer, now)).toBeNull();
  });

  it("rejects another asset, an amount above the milestone, and a milestone no longer disputed", () => {
    expect(settlementProblem(signed({ asset: qusdc }), order, milestone, provider, customer, now)).toBe("This settlement names a different asset than this order.");
    expect(settlementProblem(signed({ providerAmount: 101n }), order, milestone, provider, customer, now)).toBe("This settlement pays the provider more than the milestone holds.");
    expect(settlementProblem(signed(), order, { ...milestone, status: "SplitSettled" }, provider, customer, now)).toBe("This milestone is no longer disputed.");
  });

  it("rejects a settlement signed for another chain or contract", () => {
    expect(settlementDomainProblem(signed(), 1990, escrow)).toBeNull();
    expect(settlementDomainProblem(signed({}, 1983), 1990, escrow)).toBe("This settlement was signed for a different chain or contract.");
    expect(settlementDomainProblem(signed({}, 1990, qusdc), 1990, escrow)).toBe("This settlement was signed for a different chain or contract.");
  });
});

describe("a migrated milestone is settled by its current assignee, not the original provider", () => {
  const migrated: MilestoneView = { ...milestone, assignee: replacement };

  it("refuses the original provider as the caller", () => {
    expect(settlementProblem(signed(), order, migrated, customer, provider, now)).toBe("Only the customer or the current provider on this milestone can settle it.");
  });

  it("lets the new assignee execute only a customer signature", () => {
    expect(settlementProblem(signed(), order, migrated, customer, replacement, now)).toBeNull();
    expect(settlementProblem(signed(), order, migrated, provider, replacement, now)).toBe("This settlement was not signed by the other party on this milestone.");
  });

  it("lets the customer execute only the new assignee's signature", () => {
    expect(settlementProblem(signed(), order, migrated, replacement, customer, now)).toBeNull();
    expect(settlementProblem(signed(), order, migrated, provider, customer, now)).toBe("This settlement was not signed by the other party on this milestone.");
  });
});

describe("an imported settlement is judged only once its signer is known", () => {
  const context = { order, milestone, chainId: 1990, contract: escrow, now };

  it("reports a foreign chain or contract before the signer is recovered", () => {
    expect(importProblem(signed({}, 1983), { pending: true, signer: null }, context, customer)).toBe("This settlement was signed for a different chain or contract.");
  });

  it("reports nothing while the signer is pending or chain time is unknown", () => {
    expect(importProblem(signed(), { pending: true, signer: null }, context, customer)).toBeNull();
    expect(importProblem(signed(), { pending: false, signer: provider }, { ...context, now: null }, customer)).toBeNull();
  });

  it("reports an unreadable signature", () => {
    expect(importProblem(signed(), { pending: false, signer: null }, context, customer)).toBe("This settlement's signature cannot be read.");
  });

  it("applies the settlement rules once the signer is known", () => {
    expect(importProblem(signed(), { pending: false, signer: provider }, context, customer)).toBeNull();
    expect(importProblem(signed(), { pending: false, signer: stranger }, context, customer)).toBe("This settlement was not signed by the other party on this milestone.");
    expect(importProblem(signed({ expiry: now }), { pending: false, signer: provider }, context, customer)).toBe("This settlement has expired. Ask for a fresh one.");
  });
});

describe("settlement files are read by version", () => {
  it("reads a v3 settlement file", () => {
    const text = JSON.stringify(serializeSettlementV3(1990, escrow, settlement, "0xabcd"));
    expect(parseSettlementV3File(text)).toEqual({ ...signed(), signature: "0xabcd" });
  });

  it("names the version of a v2 settlement file", () => {
    const v2 = { orderId: 7n, milestoneId: 1, revision: 4n, asset: native, providerAmount: 40n, resolutionHash, expiry: 90_000n };
    const text = JSON.stringify(serializeSettlement(1990, escrow, v2, "0xabcd"));
    expect(() => parseSettlementV3File(text)).toThrow("This settlement was made for a SECONDLINE v2 order. Ask for one signed on this v3 order.");
  });

  it("refuses files that are not settlements", () => {
    expect(() => parseSettlementV3File("not json")).toThrow("This file is not a SECONDLINE settlement.");
    expect(() => parseSettlementV3File(JSON.stringify({ schema: "secondline.quote/2" }))).toThrow("This file is not a SECONDLINE settlement.");
  });
});

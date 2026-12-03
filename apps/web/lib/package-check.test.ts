import type { HandoffManifest } from "@secondline/protocol";
import { zeroHash, type Address } from "viem";
import { describe, expect, it } from "vitest";

import type { MilestoneView, OrderView } from "./order-model";
import { packageProblems } from "./package-check";

const outgoing: Address = "0x00000000000000000000000000000000000000a1";
const stranger: Address = "0x00000000000000000000000000000000000000d1";
const escrow: Address = "0x087780141702e87917bC1606dbEa341654a7D527";

const order: OrderView = {
  id: 5n, customer: "0x00000000000000000000000000000000000000c1", originalProvider: outgoing, resolver: "0x00000000000000000000000000000000000000e1",
  asset: "0x0000000000000000000000000000000000000000", funded: 300n, remaining: 300n, providerAllocated: 0n, customerRefundAllocated: 0n,
  acceptBy: 500n, revision: 3n, milestoneCount: 3, terminalCount: 0, termsHash: zeroHash, status: "Active",
};

const milestone = (id: number, overrides: Partial<MilestoneView> = {}): MilestoneView => ({
  id, assignee: outgoing, amount: 100n, dueAt: 2_000n, submittedAt: 0n, version: 1n, disputedAt: 0n,
  scopeHash: zeroHash, evidenceHash: zeroHash, status: "Open", ...overrides,
});

const milestones = [milestone(0), milestone(1), milestone(2)];

const manifest = (overrides: Partial<HandoffManifest> = {}): HandoffManifest => ({
  schema: "secondline.handoff/1", chainId: 1990, contract: escrow, orderId: "5", revision: "3", termsHash: zeroHash,
  milestoneIds: [0, 1], acceptedEvidence: [], workSummary: "", outstandingScope: "Finish the API.", accessChecklist: [], files: [],
  rightsStatement: "Rights granted.", salt: "0x00000000000000000000000000000000", ...overrides,
});

const v2 = { version: "v2" as const, chainId: 1990, contract: escrow };
const v3 = { version: "v3" as const, chainId: 1990, contract: escrow };

describe("a handoff package is checked against the live order", () => {
  it("accepts a package for this order on either version", () => {
    expect(packageProblems(manifest(), order, milestones, v2)).toEqual([]);
    expect(packageProblems(manifest(), order, milestones, v3)).toEqual([]);
  });

  it("refuses a package for another contract or order", () => {
    expect(packageProblems(manifest({ contract: stranger }), order, milestones, v3)).toEqual(["This package is for another chain or contract."]);
    expect(packageProblems(manifest({ orderId: "6" }), order, milestones, v3)).toEqual(["This package is for another order."]);
  });

  it("on v2 refuses a package once the order revision moved", () => {
    expect(packageProblems(manifest({ revision: "2" }), order, milestones, v2)).toEqual(["The order changed since this package was made. Ask the customer for a fresh one."]);
  });

  it("on v3 ignores the order revision because each item binds its own version", () => {
    expect(packageProblems(manifest({ revision: "2" }), order, milestones, v3)).toEqual([]);
  });

  it("on v3 names each listed milestone that is no longer open with the same assignee", () => {
    const changed = [milestone(0), milestone(1, { status: "Submitted" }), milestone(2, { assignee: stranger })];
    expect(packageProblems(manifest({ milestoneIds: [0, 1, 2] }), order, changed, v3)).toEqual([
      "M2 is no longer open and assigned to the outgoing provider.",
      "M3 is no longer open and assigned to the outgoing provider.",
    ]);
  });

  it("on v3 ignores milestones the package does not list", () => {
    const changed = [milestone(0), milestone(1), milestone(2, { status: "Settled", assignee: stranger })];
    expect(packageProblems(manifest(), order, changed, v3)).toEqual([]);
  });

  it("on v3 names a listed milestone the order does not have", () => {
    expect(packageProblems(manifest({ milestoneIds: [0, 5] }), order, milestones, v3)).toEqual(["M6 does not exist on this order."]);
  });
});

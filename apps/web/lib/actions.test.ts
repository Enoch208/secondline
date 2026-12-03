import { zeroHash, type Address } from "viem";
import { describe, expect, it } from "vitest";

import { milestoneActions, orderActions, type Clock } from "./actions";
import type { MilestoneView, OrderView } from "./order-model";

const customer: Address = "0x00000000000000000000000000000000000000c1";
const provider: Address = "0x00000000000000000000000000000000000000a1";
const resolver: Address = "0x00000000000000000000000000000000000000e1";

const order = (status: OrderView["status"]): OrderView => ({
  id: 1n, customer, originalProvider: provider, resolver, asset: "0x0000000000000000000000000000000000000000",
  funded: 100n, remaining: 100n, providerAllocated: 0n, customerRefundAllocated: 0n, acceptBy: 500n, revision: 1n,
  milestoneCount: 1, terminalCount: 0, termsHash: zeroHash, status,
});

const milestone = (status: MilestoneView["status"], submittedAt = 0n): MilestoneView => ({
  id: 0, assignee: provider, amount: 100n, dueAt: 1_000n, submittedAt, version: null, disputedAt: null, scopeHash: zeroHash, evidenceHash: zeroHash, status,
});

const clock = (now: bigint): Clock => ({ now, review: 100n, grace: 50n, reviewFrom: "submission", resolution: null });

describe("milestone actions follow the spec boundaries", () => {
  it("lets the assignee submit until due + grace, then only the customer can recover", () => {
    expect(milestoneActions(order("Active"), milestone("Open"), provider, clock(1_049n))).toEqual(["submit"]);
    expect(milestoneActions(order("Active"), milestone("Open"), provider, clock(1_050n))).toEqual([]);
    expect(milestoneActions(order("Active"), milestone("Open"), customer, clock(1_050n))).toEqual(["handoff", "refund"]);
  });

  it("closes disputes and opens claims exactly at the review cutoff", () => {
    expect(milestoneActions(order("Active"), milestone("Submitted", 900n), customer, clock(999n))).toEqual(["approve", "dispute"]);
    expect(milestoneActions(order("Active"), milestone("Submitted", 900n), customer, clock(1_000n))).toEqual(["approve"]);
    expect(milestoneActions(order("Active"), milestone("Submitted", 900n), provider, clock(1_000n))).toEqual(["claim"]);
  });

  it("never offers handoff or refund for submitted or disputed work", () => {
    const submitted = milestoneActions(order("Active"), milestone("Submitted", 900n), customer, clock(5_000n));
    const disputed = milestoneActions(order("Active"), milestone("Disputed", 900n), customer, clock(5_000n));
    expect(submitted).not.toContain("handoff");
    expect(disputed).toEqual(["resolve"]);
  });

  it("offers nothing before acceptance and only accept or cancel on the order", () => {
    expect(milestoneActions(order("PendingAcceptance"), milestone("Open"), provider, clock(0n))).toEqual([]);
    expect(orderActions(order("PendingAcceptance"), provider, 499n)).toEqual(["accept"]);
    expect(orderActions(order("PendingAcceptance"), provider, 500n)).toEqual([]);
    expect(orderActions(order("PendingAcceptance"), customer, 900n)).toEqual(["cancel"]);
  });
});

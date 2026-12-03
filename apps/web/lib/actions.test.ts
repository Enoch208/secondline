import { zeroHash, type Address } from "viem";
import { describe, expect, it } from "vitest";

import { milestoneActions, orderActions, reviewEndsAt, stalledAt, type Clock } from "./actions";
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

const v3Clock = (now: bigint): Clock => ({ now, review: 100n, grace: 50n, reviewFrom: "laterOfSubmissionAndDue", resolution: 400n });

describe("v3 review timing", () => {
  it("keeps dispute open until dueAt + review after an early submission and offers no claim before it", () => {
    const early = milestone("Submitted", 900n);
    expect(reviewEndsAt(early, v3Clock(0n))).toBe(1_100n);
    expect(milestoneActions(order("Active"), early, customer, v3Clock(1_099n))).toEqual(["approve", "dispute"]);
    expect(milestoneActions(order("Active"), early, provider, v3Clock(1_099n))).toEqual([]);
    expect(milestoneActions(order("Active"), early, customer, v3Clock(1_100n))).toEqual(["approve"]);
    expect(milestoneActions(order("Active"), early, provider, v3Clock(1_100n))).toEqual(["claim"]);
  });

  it("counts from the submission when it is later than the due date", () => {
    expect(reviewEndsAt(milestone("Submitted", 1_200n), v3Clock(0n))).toBe(1_300n);
  });

  it("leaves the v2 rule unchanged", () => {
    expect(reviewEndsAt(milestone("Submitted", 900n), clock(0n))).toBe(1_000n);
  });
});

describe("stalled settlement", () => {
  const disputed = { ...milestone("Disputed", 900n), disputedAt: 2_000n };
  it("is disputedAt + resolution on v3 only when disputed", () => {
    expect(stalledAt(disputed, v3Clock(0n))).toBe(2_400n);
    expect(stalledAt(milestone("Submitted", 900n), v3Clock(0n))).toBeNull();
  });
  it("is null on v2", () => {
    expect(stalledAt(disputed, clock(0n))).toBeNull();
    expect(stalledAt({ ...disputed, disputedAt: null }, v3Clock(0n))).toBeNull();
  });
});

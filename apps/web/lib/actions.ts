import type { Address } from "viem";

import type { MilestoneView, OrderView } from "./order-model";

export type MilestoneAction = "submit" | "approve" | "dispute" | "claim" | "refund" | "handoff" | "resolve";

export type Clock = {
  readonly now: bigint;
  readonly review: bigint;
  readonly grace: bigint;
  readonly reviewFrom: "submission" | "laterOfSubmissionAndDue";
  readonly resolution: bigint | null;
};

const same = (left: Address, right: Address | undefined) => right !== undefined && left.toLowerCase() === right.toLowerCase();

export function overdueAt(milestone: MilestoneView, clock: Clock): bigint {
  return milestone.dueAt + clock.grace;
}

export function reviewEndsAt(milestone: MilestoneView, clock: Clock): bigint {
  const start = clock.reviewFrom === "laterOfSubmissionAndDue" && milestone.dueAt > milestone.submittedAt ? milestone.dueAt : milestone.submittedAt;
  return start + clock.review;
}

export function stalledAt(milestone: MilestoneView, clock: Clock): bigint | null {
  if (clock.resolution === null || milestone.status !== "Disputed" || milestone.disputedAt === null) return null;
  return milestone.disputedAt + clock.resolution;
}

export function milestoneActions(order: OrderView, milestone: MilestoneView, account: Address | undefined, clock: Clock): MilestoneAction[] {
  if (order.status !== "Active" || account === undefined) return [];
  const customer = same(order.customer, account);
  const assignee = same(milestone.assignee, account);
  const resolver = same(order.resolver, account);
  const actions: MilestoneAction[] = [];
  if (milestone.status === "Open") {
    if (assignee && clock.now < overdueAt(milestone, clock)) actions.push("submit");
    if (customer) actions.push("handoff");
    if (customer && clock.now >= overdueAt(milestone, clock)) actions.push("refund");
  }
  if (milestone.status === "Submitted") {
    if (customer) actions.push("approve");
    if (customer && clock.now < reviewEndsAt(milestone, clock)) actions.push("dispute");
    if (assignee && clock.now >= reviewEndsAt(milestone, clock)) actions.push("claim");
  }
  if (milestone.status === "Disputed" && (resolver || customer || assignee)) actions.push("resolve");
  return actions;
}

export type OrderAction = "accept" | "cancel";

export function orderActions(order: OrderView, account: Address | undefined, now: bigint): OrderAction[] {
  if (order.status !== "PendingAcceptance" || account === undefined) return [];
  const actions: OrderAction[] = [];
  if (same(order.originalProvider, account) && now < order.acceptBy) actions.push("accept");
  if (same(order.customer, account)) actions.push("cancel");
  return actions;
}

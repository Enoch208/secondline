export const MAX_MILESTONES = 16;
export const PILOT_REVIEW_SECONDS = 48n * 3600n;
export const PILOT_GRACE_SECONDS = 24n * 3600n;
export const NATIVE_ASSET = "0x0000000000000000000000000000000000000000" as const;

export const orderStatuses = ["PendingAcceptance", "Active", "Closed", "Cancelled"] as const;
export type OrderStatus = (typeof orderStatuses)[number];

export const milestoneStatuses = [
  "Open",
  "Submitted",
  "Disputed",
  "Settled",
  "Refunded",
  "SplitSettled",
] as const;
export type MilestoneStatus = (typeof milestoneStatuses)[number];

export const terminalMilestoneStatuses: readonly MilestoneStatus[] = ["Settled", "Refunded", "SplitSettled"];

export function orderStatusOf(index: number): OrderStatus {
  const status = orderStatuses[index];
  if (status === undefined) throw new RangeError(`Unknown order status ${index}`);
  return status;
}

export function milestoneStatusOf(index: number): MilestoneStatus {
  const status = milestoneStatuses[index];
  if (status === undefined) throw new RangeError(`Unknown milestone status ${index}`);
  return status;
}

export function milestoneLabel(id: number): string {
  return `M${id + 1}`;
}

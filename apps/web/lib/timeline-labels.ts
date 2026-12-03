const LABELS: Record<string, string> = {
  OrderCreated: "Order created and funded",
  OrderAccepted: "Provider accepted",
  OrderCancelled: "Cancelled before acceptance",
  MilestoneSubmitted: "Work submitted",
  MilestoneDisputed: "Submission disputed",
  MilestoneSettled: "Milestone settled",
  DisputeTimedOut: "Stalled dispute settled",
  MilestoneReassigned: "Milestone reassigned",
  OrderMigrated: "Handoff executed",
  MilestoneRefunded: "Milestone refunded",
  OrderClosed: "Order closed",
  CreditAllocated: "Credit allocated",
};

export function timelineLabel(eventName: string): string {
  return LABELS[eventName] ?? eventName;
}

import { zeroHash } from "viem";
import { describe, expect, it } from "vitest";

import { toMilestoneView } from "./order-model";

const assignee = "0x00000000000000000000000000000000000000a1";
const v2Raw = { assignee, amount: 100n, dueAt: 1_000n, submittedAt: 900n, scopeHash: zeroHash, evidenceHash: zeroHash, status: 1 };

describe("milestones read the same view from either escrow", () => {
  it("leaves version and disputedAt empty on v2", () => {
    expect(toMilestoneView(0, v2Raw, "v2")).toEqual({ ...v2Raw, id: 0, version: null, disputedAt: null, status: "Submitted" });
  });

  it("keeps v3's milestone version and dispute time", () => {
    expect(toMilestoneView(2, { ...v2Raw, version: 3n, disputedAt: 950n, status: 2 }, "v3")).toEqual({ ...v2Raw, id: 2, version: 3n, disputedAt: 950n, status: "Disputed" });
  });

  it("rejects a v2-shaped read on v3", () => {
    expect(() => toMilestoneView(0, v2Raw, "v3")).toThrow();
  });
});

import { describe, expect, it } from "vitest";

import { crumbsFor } from "./crumbs";

describe("breadcrumbs read versioned order routes", () => {
  it("folds the version into the order crumb and names the milestone", () => {
    expect(crumbsFor("/orders/v3/5/dispute/1")).toEqual([
      { label: "Orders", to: "/orders" },
      { label: "Order #5 · v3", to: "/orders/v3/5" },
      { label: "Dispute", to: "/orders/v3/5/dispute" },
      { label: "M2", to: "/orders/v3/5/dispute/1" },
    ]);
  });

  it("reads v2 routes the same way", () => {
    expect(crumbsFor("/orders/v2/12/handoff")).toEqual([
      { label: "Orders", to: "/orders" },
      { label: "Order #12 · v2", to: "/orders/v2/12" },
      { label: "Handoff", to: "/orders/v2/12/handoff" },
    ]);
  });

  it("keeps the fixed pages", () => {
    expect(crumbsFor("/orders/new")).toEqual([{ label: "Orders", to: "/orders" }, { label: "New order", to: "/orders/new" }]);
    expect(crumbsFor("/proof")).toEqual([{ label: "Proof", to: "/proof" }]);
    expect(crumbsFor("/")).toEqual([]);
  });

  it("labels an unversioned order id as an order", () => {
    expect(crumbsFor("/orders/9")).toEqual([{ label: "Orders", to: "/orders" }, { label: "Order #9", to: "/orders/9" }]);
  });
});

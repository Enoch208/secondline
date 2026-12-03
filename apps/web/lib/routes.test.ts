import { describe, expect, it } from "vitest";

import { legacyOrderRedirects } from "./legacy-routes";
import { disputePath, handoffPath, mergeOrderRefs, orderPath } from "./routes";

describe("legacyOrderRedirects", () => {
  it("sends unversioned order links to v2", () => {
    expect(legacyOrderRedirects()).toEqual([
      { source: "/orders/:id(\\d{1,30})", destination: "/orders/v2/:id", permanent: true },
      { source: "/orders/:id(\\d{1,30})/handoff", destination: "/orders/v2/:id/handoff", permanent: true },
      { source: "/orders/:id(\\d{1,30})/dispute/:m(\\d{1,2})", destination: "/orders/v2/:id/dispute/:m", permanent: true },
    ]);
  });
});

describe("path helpers", () => {
  it("builds versioned paths", () => {
    expect(orderPath("v3", 7n)).toBe("/orders/v3/7");
    expect(handoffPath("v2", 2n)).toBe("/orders/v2/2/handoff");
    expect(handoffPath("v2", 2n, 1)).toBe("/orders/v2/2/handoff?m=1");
    expect(disputePath("v3", 4n, 0)).toBe("/orders/v3/4/dispute/0");
  });
});

describe("mergeOrderRefs", () => {
  it("puts v3 first then ids descending", () => {
    expect(mergeOrderRefs([2n, 1n], [3n])).toEqual([
      { version: "v3", id: 3n },
      { version: "v2", id: 2n },
      { version: "v2", id: 1n },
    ]);
  });
});

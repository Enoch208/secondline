import { escrowAbi, escrowV3Abi } from "@secondline/protocol";
import { describe, expect, it } from "vitest";

import { timelineLabel } from "./timeline-labels";

const orderEvents = [...escrowAbi, ...escrowV3Abi].flatMap((item) => (item.type === "event" && item.inputs.some((input) => input.name === "orderId") ? [item.name] : []));

describe("every order event has a timeline label", () => {
  it("labels each v2 and v3 event that carries an order id", () => {
    expect(orderEvents.length).toBeGreaterThan(10);
    for (const name of orderEvents) expect(timelineLabel(name), name).not.toBe(name);
  });

  it("names a timed-out dispute", () => {
    expect(timelineLabel("DisputeTimedOut")).toBe("Stalled dispute settled");
  });
});

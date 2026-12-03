import { describe, expect, it } from "vitest";

import { fundingDisclosure } from "./disclosure";

const v2Text =
  "Pilot software, not audited. Gas is paid separately in QIE. An unreachable resolver can lock a disputed milestone until you and the provider settle mutually. The terms file holds your private scope: share it with the provider directly, never publicly.";

describe("fundingDisclosure", () => {
  it("keeps the v2 text exactly and ignores the resolution period", () => {
    expect(fundingDisclosure("v2", null)).toBe(v2Text);
    expect(fundingDisclosure("v2", 1_209_600n)).toBe(v2Text);
  });

  it("states the v3 stalled-dispute split with the period read from the escrow", () => {
    const text = fundingDisclosure("v3", 1_209_600n);
    expect(text).toContain(
      "If the resolver does not rule within 336 h of a dispute, either party can settle that milestone as an even split: the provider gets half, rounded down, and the customer the rest.",
    );
    expect(text).not.toContain("lock a disputed milestone");
    expect(text.startsWith("Pilot software, not audited. Gas is paid separately in QIE. ")).toBe(true);
    expect(text.endsWith("The terms file holds your private scope: share it with the provider directly, never publicly.")).toBe(true);
  });

  it("formats a short local period", () => {
    expect(fundingDisclosure("v3", 60n)).toContain("within 1 min of a dispute");
  });

  it("names the period generically while it is unread", () => {
    expect(fundingDisclosure("v3", null)).toContain("within the escrow's resolution period of a dispute");
  });
});

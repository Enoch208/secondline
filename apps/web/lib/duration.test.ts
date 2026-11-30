import { describe, expect, it } from "vitest";

import { durationText } from "./duration";

describe("durationText", () => {
  it("prints whole hours, minutes or seconds without fractions", () => {
    expect(durationText(172_800n)).toBe("48 h");
    expect(durationText("86400")).toBe("24 h");
    expect(durationText(300)).toBe("5 min");
    expect(durationText(90n)).toBe("90 s");
  });
});

import { describe, expect, it } from "vitest";

import type { AssetInfo } from "./assets";
import { refuseOnShortfall } from "./funding-guard";

const qusdc: AssetInfo = { address: "0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5", symbol: "QUSDC", decimals: 6, native: false, known: true };

describe("refuseOnShortfall", () => {
  it("lets funding go on with no shortfall", () => {
    expect(() => refuseOnShortfall(qusdc, 0n)).not.toThrow();
  });

  it("refuses with the paused-funding sentence", () => {
    expect(() => refuseOnShortfall(qusdc, 1_000_000n)).toThrow(
      "The escrow's QUSDC balance is 1 QUSDC short of what it owes, so new deposits would cover the gap. Funding in QUSDC is paused.",
    );
  });
});

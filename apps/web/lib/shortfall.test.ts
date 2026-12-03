import { describe, expect, it } from "vitest";

import type { AssetInfo } from "./assets";
import { firstLine, fundingPause, shortfallFromBalances } from "./shortfall";

const qusdc: AssetInfo = { address: "0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5", symbol: "QUSDC", decimals: 6, native: false, known: true };

describe("v2 shortfall from reads", () => {
  it("is zero when the balance covers escrowed plus claimable", () => {
    expect(shortfallFromBalances(5n, 3n, 8n)).toBe(0n);
    expect(shortfallFromBalances(5n, 3n, 10n)).toBe(0n);
  });

  it("is the missing amount when the balance is short", () => {
    expect(shortfallFromBalances(5n, 3n, 6n)).toBe(2n);
  });
});

describe("error text", () => {
  it("keeps only the first line", () => {
    expect(firstLine("rpc failed\nDetails: x")).toBe("rpc failed");
  });
});

describe("fundingPause", () => {
  it("leaves an asset with no shortfall fundable", () => {
    expect(fundingPause(qusdc, { kind: "value", value: 0n })).toBeNull();
  });

  it("pauses an asset with a shortfall and names the amount in that asset", () => {
    expect(fundingPause(qusdc, { kind: "value", value: 2_500_000n })).toBe(
      "The escrow's QUSDC balance is 2.5 QUSDC short of what it owes, so new deposits would cover the gap. Funding in QUSDC is paused.",
    );
  });

  it("pauses while the read is pending", () => {
    expect(fundingPause(qusdc, { kind: "reading" })).toBe("Checking the escrow's QUSDC balance…");
  });

  it("pauses with the first line of a failed read", () => {
    expect(fundingPause(qusdc, { kind: "failed", message: "HTTP request failed\nDetails: x" })).toBe("HTTP request failed");
  });
});

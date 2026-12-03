import { describe, expect, it } from "vitest";

import { firstLine, shortfallFromBalances } from "./shortfall";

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

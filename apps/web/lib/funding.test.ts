import { qusdcMainnet } from "@secondline/protocol";
import { describe, expect, it } from "vitest";

import { fundingPlan, tokenOption } from "./funding";

const total = 1_500_000n;
const other = "0x1111111111111111111111111111111111111111";
const goodRead = { token: qusdcMainnet.address, decimals: 6, symbol: "QUSDC" };

describe("fundingPlan", () => {
  it("funds a native order directly", () => {
    expect(fundingPlan({ native: true, allowance: null, total })).toBe("fund");
    expect(fundingPlan({ native: true, allowance: 0n, total })).toBe("fund");
  });

  it("funds when the allowance equals the total", () => {
    expect(fundingPlan({ native: false, allowance: total, total })).toBe("fund");
  });

  it("keeps funding, not re-approving, after a failed or unknown fund that left the approval in place", () => {
    const afterApproval = fundingPlan({ native: false, allowance: total, total });
    const afterFailedFund = fundingPlan({ native: false, allowance: total, total });
    expect([afterApproval, afterFailedFund]).toEqual(["fund", "fund"]);
  });

  it("funds when the allowance already exceeds the total", () => {
    expect(fundingPlan({ native: false, allowance: total + 1n, total })).toBe("fund");
  });

  it("asks for approval when the allowance is short", () => {
    expect(fundingPlan({ native: false, allowance: total - 1n, total })).toBe("approve");
    expect(fundingPlan({ native: false, allowance: 0n, total })).toBe("approve");
  });

  it("waits while the allowance is unread", () => {
    expect(fundingPlan({ native: false, allowance: null, total })).toBe("reading");
  });
});

describe("tokenOption", () => {
  it("offers no choice on a v2 target", () => {
    expect(tokenOption({ version: "v2", pin: qusdcMainnet, read: goodRead, failed: false })).toEqual({ status: "none" });
  });

  it("offers no choice without a target", () => {
    expect(tokenOption({ version: null, pin: qusdcMainnet, read: goodRead, failed: false })).toEqual({ status: "none" });
  });

  it("disables the token on v3 when no token is pinned", () => {
    expect(tokenOption({ version: "v3", pin: null, read: null, failed: false })).toEqual({
      status: "disabled",
      symbol: null,
      reason: "No settlement token is configured for this network.",
    });
  });

  it("reports reading while the token details load", () => {
    expect(tokenOption({ version: "v3", pin: qusdcMainnet, read: null, failed: false })).toEqual({ status: "reading", symbol: "QUSDC" });
  });

  it("disables the token when the reads fail", () => {
    expect(tokenOption({ version: "v3", pin: qusdcMainnet, read: null, failed: true })).toEqual({
      status: "disabled",
      symbol: "QUSDC",
      reason: "QUSDC details could not be read. Try again.",
    });
  });

  it("disables the token when the escrow accepts another token", () => {
    expect(tokenOption({ version: "v3", pin: qusdcMainnet, read: { ...goodRead, token: other }, failed: false })).toEqual({
      status: "disabled",
      symbol: "QUSDC",
      reason: "This escrow accepts a different token than QUSDC.",
    });
  });

  it("is ready when the escrow token matches the pin", () => {
    expect(tokenOption({ version: "v3", pin: qusdcMainnet, read: goodRead, failed: false })).toEqual({
      status: "ready",
      info: { address: qusdcMainnet.address, symbol: "QUSDC", decimals: 6, native: false, known: true },
    });
  });
});

import { qusdcMainnet } from "@secondline/protocol";
import { describe, expect, it } from "vitest";

import { allowanceAfterReceipt, fundingPlan, largerAllowance, tokenOption } from "./funding";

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

  it("follows the re-read allowance: approve at zero, then fund once a confirmed approve shows the total", () => {
    const reads = [0n, total];
    expect(reads.map((allowance) => fundingPlan({ native: false, allowance, total }))).toEqual(["approve", "fund"]);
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

describe("allowanceAfterReceipt", () => {
  it("uses the normal read when no approval receipt is pinned", () => {
    expect(allowanceAfterReceipt({ latest: 0n, atReceipt: null })).toEqual({ value: 0n, release: false });
    expect(allowanceAfterReceipt({ latest: null, atReceipt: null })).toEqual({ value: null, release: false });
  });

  it("waits for the read at the approval's block", () => {
    expect(allowanceAfterReceipt({ latest: 0n, atReceipt: { value: null, failed: false } })).toEqual({ value: null, release: false });
  });

  it("trusts the approval's block over a lagging backend that still shows the old allowance", () => {
    const result = allowanceAfterReceipt({ latest: 0n, atReceipt: { value: total, failed: false } });
    expect(result).toEqual({ value: total, release: false });
    expect(fundingPlan({ native: false, allowance: result.value, total })).toBe("fund");
  });

  it("keeps the approval's block while the normal read is refetching", () => {
    expect(allowanceAfterReceipt({ latest: null, atReceipt: { value: total, failed: false } })).toEqual({ value: total, release: false });
  });

  it("hands back to the normal read once it has caught up", () => {
    expect(allowanceAfterReceipt({ latest: total, atReceipt: { value: total, failed: false } })).toEqual({ value: total, release: true });
  });

  it("falls back to the normal read when the block read fails", () => {
    expect(allowanceAfterReceipt({ latest: 0n, atReceipt: { value: null, failed: true } })).toEqual({ value: 0n, release: true });
  });
});

describe("largerAllowance", () => {
  it("is true only when an existing allowance exceeds the total", () => {
    expect(largerAllowance(total + 1n, total)).toBe(true);
    expect(largerAllowance(total, total)).toBe(false);
    expect(largerAllowance(0n, total)).toBe(false);
    expect(largerAllowance(null, total)).toBe(false);
  });
});

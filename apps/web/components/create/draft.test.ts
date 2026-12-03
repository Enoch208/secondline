import { NATIVE_ASSET, qieMainnet, qusdcMainnet, termsHash } from "@secondline/protocol";
import { describe, expect, it } from "vitest";

import { assetInfo, type AssetInfo } from "../../lib/assets";
import { checkDraft, type CheckContext, type Draft } from "./draft";

const customer = "0x1111111111111111111111111111111111111111";
const provider = "0x2222222222222222222222222222222222222222";
const resolver = "0x3333333333333333333333333333333333333333";
const contract = "0x4444444444444444444444444444444444444444";

const qie = assetInfo(qieMainnet, NATIVE_ASSET);
const qusdc: AssetInfo = { address: qusdcMainnet.address, symbol: "QUSDC", decimals: 6, native: false, known: true };

function draft(amounts: readonly string[], asset: Draft["asset"]): Draft {
  return {
    provider,
    resolver,
    acceptBy: "2027-01-01T00:00",
    notes: "",
    salt: `0x${"ab".repeat(16)}`,
    asset,
    milestones: amounts.map((amount, index) => ({
      key: `k${index}`,
      title: `Milestone ${index + 1}`,
      scope: "Deliver the agreed work.",
      amount,
      due: "2027-02-01T00:00",
      salt: `0x${String(index).padStart(32, "0")}`,
    })),
  };
}

function context(asset: AssetInfo, cap: bigint | null): CheckContext {
  return { customer, contract, chainId: qieMainnet.id, reviewSeconds: 172_800n, graceSeconds: 86_400n, fundingBlock: null, asset, cap, now: 1_790_000_000n };
}

describe("checkDraft amounts", () => {
  it("rejects more decimals than the token has", () => {
    const checked = checkDraft(draft(["0.0000001"], "token"), context(qusdc, 500_000_000n));
    expect(checked.errors["m0.amount"]).toBe("QUSDC amounts use at most 6 decimal places.");
    expect(checked.ready).toBeNull();
  });

  it("accepts the same amount in 18-decimal QIE", () => {
    const checked = checkDraft(draft(["0.0000001"], "native"), context(qie, 100n * 10n ** 18n));
    expect(checked.errors["m0.amount"]).toBeUndefined();
    expect(checked.total).toBe(100_000_000_000n);
  });

  it("still asks for a positive amount", () => {
    expect(checkDraft(draft(["0"], "token"), context(qusdc, null)).errors["m0.amount"]).toBe("Enter an amount greater than zero.");
    expect(checkDraft(draft([""], "native"), context(qie, null)).errors["m0.amount"]).toBe("Enter an amount greater than zero.");
  });

  it("parses token amounts in 6-decimal base units", () => {
    expect(checkDraft(draft(["1.5", "0.000001"], "token"), context(qusdc, null)).total).toBe(1_500_001n);
  });
});

describe("checkDraft cap", () => {
  it("names the cap in the selected asset when the total is above it", () => {
    const checked = checkDraft(draft(["250", "250.000001"], "token"), context(qusdc, 500_000_000n));
    expect(checked.total).toBe(500_000_001n);
    expect(checked.errors.total).toBe("The total is above this escrow's per-order cap of 500 QUSDC.");
    expect(checked.errors.total).toContain("500 QUSDC");
    expect(checked.ready).toBeNull();
  });

  it("allows a total equal to the cap", () => {
    const checked = checkDraft(draft(["500"], "token"), context(qusdc, 500_000_000n));
    expect(checked.errors.total).toBeUndefined();
    expect(checked.ready).not.toBeNull();
  });

  it("names the native cap in QIE", () => {
    const checked = checkDraft(draft(["101"], "native"), context(qie, 100n * 10n ** 18n));
    expect(checked.errors.total).toBe("The total is above this escrow's per-order cap of 100 QIE.");
  });

  it("skips the cap check while the cap is unread", () => {
    expect(checkDraft(draft(["1000"], "token"), context(qusdc, null)).errors.total).toBeUndefined();
  });
});

describe("checkDraft asset", () => {
  it("commits a ready QUSDC draft to the QUSDC address", () => {
    const checked = checkDraft(draft(["1.5", "2"], "token"), context(qusdc, 500_000_000n));
    expect(checked.errors).toEqual({});
    expect(checked.ready?.args.asset).toBe(qusdcMainnet.address);
    expect(checked.ready?.terms.asset).toBe(qusdcMainnet.address);
    expect(checked.ready?.args.milestones.map((m) => m.amount)).toEqual([1_500_000n, 2_000_000n]);
    expect(checked.ready?.terms.milestones.map((m) => m.amount)).toEqual(["1500000", "2000000"]);
    expect(checked.ready === null ? null : termsHash(checked.ready.terms)).toBe(checked.ready?.args.termsHash);
  });

  it("commits a native draft to the native asset", () => {
    const checked = checkDraft(draft(["1"], "native"), context(qie, 100n * 10n ** 18n));
    expect(checked.ready?.args.asset).toBe(NATIVE_ASSET);
    expect(checked.ready?.terms.asset).toBe(NATIVE_ASSET);
  });

  it("refuses a token draft checked against the native asset", () => {
    const checked = checkDraft(draft(["1"], "token"), context(qie, null));
    expect(checked.errors.asset).toBe("The selected asset is not available on this escrow.");
    expect(checked.ready).toBeNull();
  });

  it("refuses a native draft checked against a token", () => {
    const checked = checkDraft(draft(["1"], "native"), context(qusdc, null));
    expect(checked.errors.asset).toBe("The selected asset is not available on this escrow.");
    expect(checked.ready).toBeNull();
  });
});

describe("checkDraft chain terms and funding pause", () => {
  it("is not ready until the review and grace periods have been read", () => {
    const base = context(qie, 100n * 10n ** 18n);
    for (const unread of [{ reviewSeconds: null }, { graceSeconds: null }]) {
      const checked = checkDraft(draft(["1"], "native"), { ...base, ...unread });
      expect(checked.ready).toBeNull();
      expect(checked.errors.periods).toBe("Reading the escrow's review and grace periods…");
    }
  });

  it("is ready once both periods are read", () => {
    expect(checkDraft(draft(["1"], "native"), context(qie, 100n * 10n ** 18n)).ready).not.toBeNull();
  });

  it("blocks the selected asset while its funding is paused", () => {
    const checked = checkDraft(draft(["1"], "native"), { ...context(qie, 100n * 10n ** 18n), fundingBlock: "Funding in QIE is paused." });
    expect(checked.errors.asset).toBe("Funding in QIE is paused.");
    expect(checked.ready).toBeNull();
  });
});

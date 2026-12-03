import { NATIVE_ASSET, qieMainnet, qusdcMainnet } from "@secondline/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import { foundry } from "viem/chains";

import { assetInfo, tokenAvailability, tokenPinFor } from "./assets";

const local = { ...foundry, id: 31337 } as unknown as Parameters<typeof assetInfo>[0];
const other = "0x1111111111111111111111111111111111111111";

afterEach(() => vi.unstubAllEnvs());

describe("assetInfo", () => {
  it("resolves the native currency", () => {
    expect(assetInfo(qieMainnet, NATIVE_ASSET)).toEqual({
      address: NATIVE_ASSET,
      symbol: qieMainnet.nativeCurrency.symbol,
      decimals: qieMainnet.nativeCurrency.decimals,
      native: true,
      known: true,
    });
  });

  it("resolves the pinned QUSDC case-insensitively", () => {
    const info = assetInfo(qieMainnet, qusdcMainnet.address.toLowerCase() as `0x${string}`);
    expect(info).toMatchObject({ symbol: "QUSDC", decimals: 6, native: false, known: true });
  });

  it("treats an unpinned token as unknown units", () => {
    expect(assetInfo(qieMainnet, other)).toEqual({ address: other, symbol: "units", decimals: 0, native: false, known: false });
  });

  it("resolves the local token only on chain 31337", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCAL_TOKEN", other);
    expect(assetInfo(local, other.toUpperCase().replace("0X", "0x") as `0x${string}`)).toMatchObject({ symbol: "LUSD", decimals: 6, native: false, known: true });
    expect(assetInfo(qieMainnet, other).known).toBe(false);
  });

  it("leaves the local token unknown when unset", () => {
    expect(assetInfo(local, other).known).toBe(false);
  });
});

describe("tokenAvailability", () => {
  const good = { token: qusdcMainnet.address, decimals: 6, symbol: "QUSDC" };

  it("is ready when the read matches the pin", () => {
    const result = tokenAvailability(qusdcMainnet, { ...good, token: qusdcMainnet.address.toLowerCase() as `0x${string}` });
    expect(result).toEqual({ status: "ready", info: { address: qusdcMainnet.address, symbol: "QUSDC", decimals: 6, native: false, known: true } });
  });

  it("disables without a pin", () => {
    expect(tokenAvailability(null, good)).toEqual({ status: "disabled", reason: "No settlement token is configured for this network." });
  });

  it("disables when the escrow token differs", () => {
    expect(tokenAvailability(qusdcMainnet, { ...good, token: other })).toEqual({ status: "disabled", reason: "This escrow accepts a different token than QUSDC." });
  });

  it("disables on wrong decimals", () => {
    expect(tokenAvailability(qusdcMainnet, { ...good, decimals: 18 })).toEqual({ status: "disabled", reason: "QUSDC reports 18 decimals, expected 6." });
  });

  it("disables when unreadable", () => {
    expect(tokenAvailability(qusdcMainnet, null)).toEqual({ status: "disabled", reason: "QUSDC details could not be read. Try again." });
  });

  it("uses the pin's symbol for a local token", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCAL_TOKEN", other);
    const pin = tokenPinFor(local);
    expect(tokenAvailability(pin, { token: other, decimals: 6, symbol: "LUSD" })).toEqual({
      status: "ready",
      info: { address: other, symbol: "LUSD", decimals: 6, native: false, known: true },
    });
    expect(tokenAvailability(pin, { token: other, decimals: 18, symbol: "LUSD" })).toEqual({ status: "disabled", reason: "LUSD reports 18 decimals, expected 6." });
  });
});

describe("tokenPinFor", () => {
  it("returns the QUSDC pin on 1990", () => {
    expect(tokenPinFor(qieMainnet)).toBe(qusdcMainnet);
  });

  it("returns the LUSD pin on 31337 when the env is set", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCAL_TOKEN", other);
    expect(tokenPinFor(local)).toEqual({ chainId: 31337, address: other, symbol: "LUSD", decimals: 6, cap: 1_000_000_000_000n });
  });

  it("returns null on 31337 when unset", () => {
    expect(tokenPinFor(local)).toBeNull();
  });

  it("returns null on 1983", () => {
    vi.stubEnv("NEXT_PUBLIC_LOCAL_TOKEN", other);
    expect(tokenPinFor({ ...qieMainnet, id: 1983 } as unknown as Parameters<typeof assetInfo>[0])).toBeNull();
  });
});

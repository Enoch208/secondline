import { getAddress } from "viem";
import { describe, expect, it } from "vitest";

import { pinnedToken, qusdcMainnet } from "../src/assets";

describe("asset pins", () => {
  it("pins QUSDC on QIE mainnet", () => {
    expect(pinnedToken(1990)).toBe(qusdcMainnet);
    expect(pinnedToken(1990)?.decimals).toBe(6);
    expect(qusdcMainnet.cap).toBe(500_000_000n);
    expect(qusdcMainnet.address).toBe(getAddress(qusdcMainnet.address));
  });

  it("has no pin on testnet or unknown chains", () => {
    expect(pinnedToken(1983)).toBeNull();
    expect(pinnedToken(1)).toBeNull();
  });
});

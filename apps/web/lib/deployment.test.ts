import { qieMainnet, qieTestnet } from "@secondline/protocol";
import { getAddress } from "viem";
import { describe, expect, it } from "vitest";

import { createTarget, resolveDeployments } from "./deployment";

const v2Address = "0x087780141702e87917bc1606dbea341654a7d527";
const v3Address = "0x00000000000000000000000000000000000000b3";

const v2Only = {
  NEXT_PUBLIC_CHAIN_ID: "1990",
  NEXT_PUBLIC_ESCROW_ADDRESS: v2Address,
  NEXT_PUBLIC_DEPLOYMENT_BLOCK: "12287292",
};

describe("deployments resolve one target per escrow version", () => {
  it("reads only v2 when only the v2 env is set", () => {
    const deployments = resolveDeployments(v2Only);
    expect(deployments.chain).toBe(qieMainnet);
    expect(deployments.v2).toEqual({
      version: "v2",
      chain: qieMainnet,
      address: "0x087780141702e87917bC1606dbEa341654a7D527",
      fromBlock: 12_287_292n,
    });
    expect(deployments.v3).toBeNull();
    expect(createTarget(deployments)).toBe(deployments.v2);
  });

  it("creates new orders on v3 once both are set", () => {
    const deployments = resolveDeployments({ ...v2Only, NEXT_PUBLIC_ESCROW_V3_ADDRESS: v3Address, NEXT_PUBLIC_ESCROW_V3_BLOCK: "13000000" });
    expect(deployments.v3).toEqual({ version: "v3", chain: qieMainnet, address: getAddress(v3Address), fromBlock: 13_000_000n });
    expect(createTarget(deployments)).toBe(deployments.v3);
  });

  it("drops a malformed v3 address without touching v2", () => {
    const deployments = resolveDeployments({ ...v2Only, NEXT_PUBLIC_ESCROW_V3_ADDRESS: "0x1234", NEXT_PUBLIC_ESCROW_V3_BLOCK: "13000000" });
    expect(deployments.v3).toBeNull();
    expect(deployments.v2?.address).toBe("0x087780141702e87917bC1606dbEa341654a7D527");
    expect(createTarget(deployments)).toBe(deployments.v2);
  });

  it("scans from block zero when a block is missing", () => {
    const deployments = resolveDeployments({ NEXT_PUBLIC_CHAIN_ID: "1983", NEXT_PUBLIC_ESCROW_ADDRESS: v2Address, NEXT_PUBLIC_ESCROW_V3_ADDRESS: v3Address });
    expect(deployments.v2?.fromBlock).toBe(0n);
    expect(deployments.v3?.fromBlock).toBe(0n);
    expect(deployments.v3?.chain).toBe(qieTestnet);
  });

  it("explains why actions are disabled when nothing is deployed", () => {
    const deployments = resolveDeployments({});
    expect(deployments.v2).toBeNull();
    expect(deployments.v3).toBeNull();
    expect(createTarget(deployments)).toBeNull();
    expect(deployments.reason).toBe("The SECONDLINE escrow is not deployed on QIE Mainnet yet, so funding and order actions are disabled.");
  });
});

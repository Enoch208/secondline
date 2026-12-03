import { escrowV3Abi } from "@secondline/protocol";
import type { Config } from "wagmi";
import { readContract } from "wagmi/actions";

import type { AssetInfo } from "./assets";
import type { EscrowTarget } from "./deployment";
import { fundingPause } from "./shortfall";

export function refuseOnShortfall(info: AssetInfo, shortfall: bigint): void {
  const pause = fundingPause(info, { kind: "value", value: shortfall });
  if (pause !== null) throw new Error(pause);
}

export async function assertFundable(config: Config, target: EscrowTarget, info: AssetInfo): Promise<void> {
  if (target.version !== "v3") return;
  const shortfall = await readContract(config, { address: target.address, abi: escrowV3Abi, chainId: target.chain.id, functionName: "shortfall", args: [info.address] });
  refuseOnShortfall(info, shortfall);
}

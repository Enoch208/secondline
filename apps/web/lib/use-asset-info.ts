"use client";

import type { Address } from "viem";

import { assetInfo, type AssetInfo } from "./assets";
import { deployments } from "./deployment";
import { useEscrowTarget } from "./escrow-context";

export function useAssetInfo(asset: Address): AssetInfo {
  const chain = useEscrowTarget()?.chain ?? deployments.chain;
  return assetInfo(chain, asset);
}

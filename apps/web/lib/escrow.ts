import { NATIVE_ASSET } from "@secondline/protocol";
import type { Address } from "viem";
import { deployments } from "./deployment";

export type AssetInfo = { readonly symbol: string; readonly decimals: number; readonly native: boolean };

export function assetInfo(asset: Address): AssetInfo {
  if (asset.toLowerCase() === NATIVE_ASSET) {
    return { symbol: deployments.chain.nativeCurrency.symbol, decimals: deployments.chain.nativeCurrency.decimals, native: true };
  }
  return { symbol: "base units", decimals: 0, native: false };
}

export const sameAddress = (left: string | undefined, right: string | undefined): boolean =>
  left !== undefined && right !== undefined && left.toLowerCase() === right.toLowerCase();

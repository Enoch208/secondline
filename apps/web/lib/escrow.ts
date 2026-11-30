import { escrowAbi, NATIVE_ASSET } from "@secondline/protocol";
import type { Address } from "viem";
import { deployment } from "./deployment";

export const escrow =
  deployment.status === "ready"
    ? ({ address: deployment.escrow, abi: escrowAbi, chainId: deployment.chain.id } as const)
    : null;

export type AssetInfo = { readonly symbol: string; readonly decimals: number; readonly native: boolean };

export function assetInfo(asset: Address): AssetInfo {
  if (asset.toLowerCase() === NATIVE_ASSET) {
    return { symbol: deployment.chain.nativeCurrency.symbol, decimals: deployment.chain.nativeCurrency.decimals, native: true };
  }
  return { symbol: "base units", decimals: 0, native: false };
}

export const sameAddress = (left: string | undefined, right: string | undefined): boolean =>
  left !== undefined && right !== undefined && left.toLowerCase() === right.toLowerCase();

import { NATIVE_ASSET, pinnedToken, type SupportedChain, type TokenPin } from "@secondline/protocol";
import { isAddress, type Address } from "viem";

import { sameAddress } from "./escrow";

export type AssetInfo = {
  readonly address: Address;
  readonly symbol: string;
  readonly decimals: number;
  readonly native: boolean;
  readonly known: boolean;
};

export type TokenRead = { readonly token: Address; readonly decimals: number; readonly symbol: string };

export type TokenAvailability =
  | { readonly status: "ready"; readonly info: AssetInfo }
  | { readonly status: "disabled"; readonly reason: string };

const LOCAL_CHAIN_ID = 31337;

export function tokenPinFor(chain: SupportedChain): TokenPin | null {
  const pinned = pinnedToken(chain.id);
  if (pinned !== null) return pinned;
  const local = process.env.NEXT_PUBLIC_LOCAL_TOKEN;
  if (chain.id !== LOCAL_CHAIN_ID || local === undefined || !isAddress(local)) return null;
  return { chainId: LOCAL_CHAIN_ID, address: local, symbol: "LUSD", decimals: 6, cap: 1_000_000_000_000n };
}

export function assetInfo(chain: SupportedChain, asset: Address): AssetInfo {
  if (sameAddress(asset, NATIVE_ASSET)) {
    return { address: asset, symbol: chain.nativeCurrency.symbol, decimals: chain.nativeCurrency.decimals, native: true, known: true };
  }
  const pin = tokenPinFor(chain);
  if (pin !== null && sameAddress(asset, pin.address)) {
    return { address: asset, symbol: pin.symbol, decimals: pin.decimals, native: false, known: true };
  }
  return { address: asset, symbol: "units", decimals: 0, native: false, known: false };
}

export function tokenAvailability(pin: TokenPin | null, read: TokenRead | null): TokenAvailability {
  if (pin === null) return { status: "disabled", reason: "No settlement token is configured for this network." };
  if (read === null) return { status: "disabled", reason: `${pin.symbol} details could not be read. Try again.` };
  if (!sameAddress(read.token, pin.address)) return { status: "disabled", reason: `This escrow accepts a different token than ${pin.symbol}.` };
  if (read.decimals !== pin.decimals) return { status: "disabled", reason: `${pin.symbol} reports ${read.decimals} decimals, expected ${pin.decimals}.` };
  return { status: "ready", info: { address: pin.address, symbol: pin.symbol, decimals: pin.decimals, native: false, known: true } };
}

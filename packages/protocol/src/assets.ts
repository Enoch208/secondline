import type { Address } from "viem";

export type TokenPin = {
  readonly chainId: number;
  readonly address: Address;
  readonly symbol: string;
  readonly decimals: number;
  readonly cap: bigint;
};

export const qusdcMainnet: TokenPin = {
  chainId: 1990,
  address: "0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5",
  symbol: "QUSDC",
  decimals: 6,
  cap: 500_000_000n,
};

export function pinnedToken(chainId: number): TokenPin | null {
  return chainId === qusdcMainnet.chainId ? qusdcMainnet : null;
}

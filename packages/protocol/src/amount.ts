import { formatUnits, parseUnits } from "viem";

export function formatAmount(value: bigint, decimals: number, symbol: string): string {
  return `${formatUnits(value, decimals)} ${symbol}`;
}

export function parseAmount(input: string, decimals: number): bigint | null {
  const trimmed = input.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const fraction = trimmed.split(".")[1];
  if (fraction !== undefined && fraction.length > decimals) return null;
  return parseUnits(trimmed, decimals);
}

export function sumAmounts(values: readonly bigint[]): bigint {
  return values.reduce((total, value) => total + value, 0n);
}

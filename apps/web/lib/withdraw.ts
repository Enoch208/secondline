import { isAddress, zeroAddress, type Address } from "viem";

export function withdrawRecipientProblem(input: string, _account: Address, escrow: Address): string | null {
  const value = input.trim();
  if (!isAddress(value, { strict: true })) return "Enter a full 0x address.";
  if (value.toLowerCase() === zeroAddress) return "The zero address cannot receive funds.";
  if (value.toLowerCase() === escrow.toLowerCase()) return "The escrow cannot receive its own credit.";
  return null;
}

import { isAddress, zeroAddress, type Address } from "viem";

export function withdrawRecipientProblem(input: string, escrow: Address): string | null {
  const value = input.trim();
  if (!isAddress(value, { strict: true })) return "Enter a full 0x address.";
  if (value.toLowerCase() === zeroAddress) return "The zero address cannot receive funds.";
  if (value.toLowerCase() === escrow.toLowerCase()) return "The escrow cannot receive its own credit.";
  return null;
}

export function sendReady(input: string, confirmedFor: string | null, escrow: Address): boolean {
  return withdrawRecipientProblem(input, escrow) === null && confirmedFor === input.trim();
}

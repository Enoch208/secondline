import { isAddress, zeroAddress, type Address } from "viem";

export function withdrawRecipientProblem(input: string, escrow: Address, token: Address | null): string | null {
  const value = input.trim();
  if (!isAddress(value, { strict: true })) return "Enter a full 0x address.";
  if (value.toLowerCase() === zeroAddress) return "The zero address cannot receive funds.";
  if (value.toLowerCase() === escrow.toLowerCase()) return "The escrow cannot receive its own credit.";
  if (token !== null && value.toLowerCase() === token.toLowerCase()) return "The token contract cannot receive this credit.";
  return null;
}

export function sendReady(input: string, confirmedFor: string | null, escrow: Address, token: Address | null): boolean {
  return withdrawRecipientProblem(input, escrow, token) === null && confirmedFor === input.trim();
}

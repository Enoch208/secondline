import { getAddress, type Address } from "viem";
import { describe, expect, it } from "vitest";

import { sendReady, withdrawRecipientProblem } from "./withdraw";

const account: Address = "0x00000000000000000000000000000000000000a1";
const escrow: Address = "0x00000000000000000000000000000000000000e5";
const token: Address = "0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5";
const other = "0x00000000000000000000000000000000000000b2";

describe("withdraw recipient", () => {
  it("rejects anything that is not a full address", () => {
    for (const input of ["", "   ", "0x1234", "hello", "0x00000000000000000000000000000000000000zz", `${other}0`]) {
      expect(withdrawRecipientProblem(input, escrow, token)).toBe("Enter a full 0x address.");
    }
  });

  it("rejects the zero address", () => {
    expect(withdrawRecipientProblem("0x0000000000000000000000000000000000000000", escrow, token)).toBe("The zero address cannot receive funds.");
  });

  it("rejects the escrow itself in any casing", () => {
    expect(withdrawRecipientProblem(escrow, escrow, token)).toBe("The escrow cannot receive its own credit.");
    expect(withdrawRecipientProblem(getAddress(escrow), escrow, token)).toBe("The escrow cannot receive its own credit.");
  });

  it("rejects the token contract in any casing", () => {
    expect(withdrawRecipientProblem(token, escrow, token)).toBe("The token contract cannot receive this credit.");
    expect(withdrawRecipientProblem(token.toLowerCase(), escrow, token)).toBe("The token contract cannot receive this credit.");
  });

  it("accepts the token address when no token is pinned", () => {
    expect(withdrawRecipientProblem(token, escrow, null)).toBeNull();
  });

  it("accepts another address, with whitespace trimmed, and the account itself", () => {
    expect(withdrawRecipientProblem(` ${other} `, escrow, token)).toBeNull();
    expect(withdrawRecipientProblem(account, escrow, token)).toBeNull();
  });
});

describe("send readiness", () => {
  const zero = "0x0000000000000000000000000000000000000000";
  it("is false for an empty input with a stale confirmation", () => {
    expect(sendReady("", other, escrow, token)).toBe(false);
    expect(sendReady("", "", escrow, token)).toBe(false);
  });
  it("is false once the confirmed address is edited or nothing is confirmed", () => {
    expect(sendReady(account, other, escrow, token)).toBe(false);
    expect(sendReady(other, null, escrow, token)).toBe(false);
  });
  it("is true for the exact trimmed value that was confirmed", () => {
    expect(sendReady(` ${other} `, other, escrow, token)).toBe(true);
  });
  it("is false for the token contract even when confirmed", () => {
    expect(sendReady(token, token, escrow, token)).toBe(false);
  });
  it("is false for the escrow or zero even when confirmed", () => {
    expect(sendReady(escrow, escrow, escrow, token)).toBe(false);
    expect(sendReady(zero, zero, escrow, token)).toBe(false);
  });
});

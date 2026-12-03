import { getAddress, type Address } from "viem";
import { describe, expect, it } from "vitest";

import { withdrawRecipientProblem } from "./withdraw";

const account: Address = "0x00000000000000000000000000000000000000a1";
const escrow: Address = "0x00000000000000000000000000000000000000e5";
const other = "0x00000000000000000000000000000000000000b2";

describe("withdraw recipient", () => {
  it("rejects anything that is not a full address", () => {
    for (const input of ["", "   ", "0x1234", "hello", "0x00000000000000000000000000000000000000zz", `${other}0`]) {
      expect(withdrawRecipientProblem(input, account, escrow)).toBe("Enter a full 0x address.");
    }
  });

  it("rejects the zero address", () => {
    expect(withdrawRecipientProblem("0x0000000000000000000000000000000000000000", account, escrow)).toBe("The zero address cannot receive funds.");
  });

  it("rejects the escrow itself in any casing", () => {
    expect(withdrawRecipientProblem(escrow, account, escrow)).toBe("The escrow cannot receive its own credit.");
    expect(withdrawRecipientProblem(getAddress(escrow), account, escrow)).toBe("The escrow cannot receive its own credit.");
  });

  it("accepts another address, with whitespace trimmed, and the account itself", () => {
    expect(withdrawRecipientProblem(` ${other} `, account, escrow)).toBeNull();
    expect(withdrawRecipientProblem(account, account, escrow)).toBeNull();
  });
});

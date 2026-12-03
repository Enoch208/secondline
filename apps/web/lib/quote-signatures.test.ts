import { itemsHash, migrationTypedData, migrationV3TypedData, type SignedQuote, type SignedQuoteV3 } from "@secondline/protocol";
import { zeroHash, type Address, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";

import type { AnyQuote } from "./any-quote";
import { consentSignatureProblems, executeSignatureProblems } from "./quote-signatures";

const replacement = privateKeyToAccount(generatePrivateKey());
const outgoing = privateKeyToAccount(generatePrivateKey());
const stranger = privateKeyToAccount(generatePrivateKey());
const escrow: Address = "0x087780141702e87917bC1606dbEa341654a7D527";
const handoffHash: Hex = "0x4444444444444444444444444444444444444444444444444444444444444444";
const shortSignature: Hex = "0x00";
const badParity: Hex = `0x${"11".repeat(64)}05`;

const migrationV3: SignedQuoteV3["migration"] = {
  orderId: 5n, outgoing: outgoing.address, replacement: replacement.address, asset: "0x0000000000000000000000000000000000000000",
  items: [{ id: 0, version: 3n, oldAmount: 100n, oldDueAt: 2_000n, newAmount: 90n, newDueAt: 9_000n }],
  termsHash: zeroHash, handoffHash, expiry: 5_000n,
};
const typedV3 = migrationV3TypedData(1990, escrow, migrationV3);

const v3 = (replacementSig: Hex, outgoingSig: Hex | null): AnyQuote => ({ schema: 2, quote: { chainId: 1990, contract: escrow, migration: migrationV3, replacementSig, outgoingSig } });

describe("the outgoing provider sees why a replacement signature fails", () => {
  it("accepts the named replacement's signature", async () => {
    expect(await consentSignatureProblems(v3(await replacement.signTypedData(typedV3), null))).toEqual([]);
  });

  it("names a signature that cannot be read", async () => {
    for (const signature of [shortSignature, badParity]) {
      expect(await consentSignatureProblems(v3(signature, null))).toEqual(["The replacement signature could not be read."]);
    }
  });

  it("names a signature from someone else", async () => {
    expect(await consentSignatureProblems(v3(await stranger.signTypedData(typedV3), null))).toEqual(["The replacement signature does not match the named replacement."]);
  });
});

describe("the customer sees why either signature fails before executing", () => {
  it("accepts both named signers", async () => {
    expect(await executeSignatureProblems(v3(await replacement.signTypedData(typedV3), await outgoing.signTypedData(typedV3)))).toEqual([]);
  });

  it("names an unreadable outgoing signature", async () => {
    expect(await executeSignatureProblems(v3(await replacement.signTypedData(typedV3), shortSignature))).toEqual(["The outgoing signature could not be read."]);
    expect(await executeSignatureProblems(v3(await replacement.signTypedData(typedV3), badParity))).toEqual(["The outgoing signature could not be read."]);
  });

  it("names wrong signers and skips a missing outgoing signature", async () => {
    const strangerSig = await stranger.signTypedData(typedV3);
    expect(await executeSignatureProblems(v3(strangerSig, strangerSig))).toEqual([
      "The replacement signature is not from the named replacement.",
      "The outgoing signature is not from the current assignee.",
    ]);
    expect(await executeSignatureProblems(v3(shortSignature, null))).toEqual(["The replacement signature could not be read."]);
  });

  it("recovers v2 signers over the v2 domain", async () => {
    const items = [{ id: 0, oldAmount: 100n, oldDueAt: 2_000n, newAmount: 90n, newDueAt: 9_000n }];
    const migration: SignedQuote["migration"] = {
      orderId: 5n, revision: 3n, outgoing: outgoing.address, replacement: replacement.address, asset: migrationV3.asset,
      itemsHash: itemsHash(items), termsHash: zeroHash, handoffHash, expiry: 5_000n,
    };
    const typed = migrationTypedData(1990, escrow, migration);
    const quote: AnyQuote = { schema: 1, quote: { chainId: 1990, contract: escrow, migration, items, replacementSig: await replacement.signTypedData(typed), outgoingSig: await outgoing.signTypedData(typed) } };
    expect(await executeSignatureProblems(quote)).toEqual([]);
    expect(await executeSignatureProblems({ schema: 1, quote: { ...quote.quote, replacementSig: await replacement.signTypedData(typedV3) } })).toEqual(["The replacement signature is not from the named replacement."]);
  });
});

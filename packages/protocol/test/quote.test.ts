import { zeroAddress, zeroHash } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";

import { migrationTypedData, parseSignedQuote, quoteSigners, serializeQuote, type SignedQuote } from "../src/quote";
import { itemsHash, type MigrationItem } from "../src/typed-data";

const replacement = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const outgoing = privateKeyToAccount("0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a");
const contract = "0x00000000000000000000000000000000000000aa";
const items: MigrationItem[] = [{ id: 1, oldAmount: 60n, oldDueAt: 1_000n, newAmount: 50n, newDueAt: 2_000n }];
const migration = {
  orderId: 1n, revision: 2n, outgoing: outgoing.address, replacement: replacement.address, asset: zeroAddress,
  itemsHash: itemsHash(items), termsHash: zeroHash, handoffHash: zeroHash, expiry: 9_999n,
};

async function signed(): Promise<SignedQuote> {
  const typed = migrationTypedData(1990, contract, migration);
  return {
    chainId: 1990, contract, migration, items,
    replacementSig: await replacement.signTypedData(typed),
    outgoingSig: await outgoing.signTypedData(typed),
  };
}

describe("signed quotes", () => {
  it("round-trip through JSON and recover both signers", async () => {
    const quote = parseSignedQuote(JSON.stringify(serializeQuote(await signed())));
    const signers = await quoteSigners(quote);
    expect(signers.replacement).toBe(replacement.address);
    expect(signers.outgoing).toBe(outgoing.address);
  });

  it("rejects items that differ from the signed items hash", async () => {
    const tampered = serializeQuote(await signed());
    tampered.items[0] = { ...tampered.items[0]!, newAmount: "59" };
    expect(() => parseSignedQuote(JSON.stringify(tampered))).toThrow(/items hash/);
  });

  it("recovers a different signer when the revision is altered", async () => {
    const quote = await signed();
    const stale = { ...quote, migration: { ...quote.migration, revision: 3n } };
    expect((await quoteSigners(stale)).replacement).not.toBe(replacement.address);
  });
});

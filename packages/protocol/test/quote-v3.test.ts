import { zeroAddress, zeroHash } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";

import { migrationV3TypedData, parseSignedQuoteV3, quoteSchemaOf, quoteV3Signers, serializeQuoteV3, type SignedQuoteV3 } from "../src/quote-v3";
import { parseSignedQuote, serializeQuote } from "../src/quote";
import { itemsHash } from "../src/typed-data";

const replacement = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const outgoing = privateKeyToAccount("0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a");
const contract = "0x00000000000000000000000000000000000000aa";
const migration = {
  orderId: 1n, outgoing: outgoing.address, replacement: replacement.address, asset: zeroAddress,
  items: [{ id: 1, version: 3n, oldAmount: 60n, oldDueAt: 1_000n, newAmount: 50n, newDueAt: 2_000n }],
  termsHash: zeroHash, handoffHash: zeroHash, expiry: 9_999n,
};

function v1Json() {
  const items = [{ id: 1, oldAmount: 60n, oldDueAt: 1_000n, newAmount: 50n, newDueAt: 2_000n }];
  return serializeQuote({
    chainId: 1990, contract, items, replacementSig: "0x12", outgoingSig: null,
    migration: { orderId: 1n, revision: 2n, outgoing: outgoing.address, replacement: replacement.address, asset: zeroAddress, itemsHash: itemsHash(items), termsHash: zeroHash, handoffHash: zeroHash, expiry: 9_999n },
  });
}

async function signed(): Promise<SignedQuoteV3> {
  const typed = migrationV3TypedData(1990, contract, migration);
  return {
    chainId: 1990, contract, migration,
    replacementSig: await replacement.signTypedData(typed),
    outgoingSig: await outgoing.signTypedData(typed),
  };
}

describe("signed quotes v3", () => {
  it("round-trips through JSON unchanged", async () => {
    const quote = await signed();
    expect(parseSignedQuoteV3(JSON.stringify(serializeQuoteV3(quote)))).toEqual(quote);
  });

  it("keeps bigints as decimal strings and items nested", async () => {
    const json = serializeQuoteV3(await signed());
    expect(json.schema).toBe("secondline.quote/2");
    expect(json.migration.items[0]).toMatchObject({ version: "3", oldAmount: "60" });
    expect(json.migration.expiry).toBe("9999");
  });

  it("recovers both signers", async () => {
    const quote = parseSignedQuoteV3(JSON.stringify(serializeQuoteV3(await signed())));
    const signers = await quoteV3Signers(quote);
    expect(signers.replacement).toBe(replacement.address);
    expect(signers.outgoing).toBe(outgoing.address);
  });

  it("accepts a null outgoing signature", async () => {
    const quote = { ...(await signed()), outgoingSig: null };
    const signers = await quoteV3Signers(parseSignedQuoteV3(JSON.stringify(serializeQuoteV3(quote))));
    expect(signers.outgoing).toBeNull();
  });

  it("recovers a different signer when an item version changes", async () => {
    const quote = await signed();
    const item = quote.migration.items[0]!;
    const stale = { ...quote, migration: { ...quote.migration, items: [{ ...item, version: 4n }] } };
    expect((await quoteV3Signers(stale)).replacement).not.toBe(replacement.address);
  });

  it("rejects bad shapes", async () => {
    const json = serializeQuoteV3(await signed());
    expect(() => parseSignedQuoteV3(JSON.stringify({ ...json, migration: { ...json.migration, items: [] } }))).toThrow();
    const badId = { ...json.migration.items[0]!, id: 16 };
    expect(() => parseSignedQuoteV3(JSON.stringify({ ...json, migration: { ...json.migration, items: [badId] } }))).toThrow();
    expect(() => parseSignedQuoteV3(JSON.stringify({ ...json, migration: { ...json.migration, termsHash: "0x12" } }))).toThrow();
  });

  it("keeps v1 and v3 files apart", async () => {
    const v3 = JSON.stringify(serializeQuoteV3(await signed()));
    const v1 = JSON.stringify(v1Json());
    expect(() => parseSignedQuoteV3(v1)).toThrow();
    expect(() => parseSignedQuote(v3)).toThrow();
    expect(quoteSchemaOf(v1)).toBe(1);
    expect(quoteSchemaOf(v3)).toBe(2);
  });

  it("rejects a valid v3 body relabelled as quote/1", async () => {
    const relabelled = JSON.stringify({ ...serializeQuoteV3(await signed()), schema: "secondline.quote/1" });
    expect(quoteSchemaOf(relabelled)).toBe(1);
    expect(() => parseSignedQuoteV3(relabelled)).toThrow();
    expect(() => parseSignedQuote(relabelled)).toThrow();
  });

  it("rejects a valid v1 body relabelled as quote/2", () => {
    expect(() => parseSignedQuote(JSON.stringify(v1Json()))).not.toThrow();
    const relabelled = JSON.stringify({ ...v1Json(), schema: "secondline.quote/2" });
    expect(quoteSchemaOf(relabelled)).toBe(2);
    expect(() => parseSignedQuote(relabelled)).toThrow();
    expect(() => parseSignedQuoteV3(relabelled)).toThrow();
  });

  it("accepts only plain decimal strings in uint fields", async () => {
    const json = serializeQuoteV3(await signed());
    const item = json.migration.items[0]!;
    for (const bad of ["-1", "+1", "1.5", "1e3", "0x1", " 1", ""]) {
      expect(() => parseSignedQuoteV3(JSON.stringify({ ...json, migration: { ...json.migration, orderId: bad } }))).toThrow();
      expect(() => parseSignedQuoteV3(JSON.stringify({ ...json, migration: { ...json.migration, expiry: bad } }))).toThrow();
      for (const field of ["version", "oldAmount", "oldDueAt", "newAmount", "newDueAt"]) {
        expect(() => parseSignedQuoteV3(JSON.stringify({ ...json, migration: { ...json.migration, items: [{ ...item, [field]: bad }] } }))).toThrow();
      }
    }
  });

  it("rejects an item version that is not a string", async () => {
    const json = serializeQuoteV3(await signed());
    const item = json.migration.items[0]!;
    for (const version of [3, null, true, ["3"]]) {
      expect(() => parseSignedQuoteV3(JSON.stringify({ ...json, migration: { ...json.migration, items: [{ ...item, version }] } }))).toThrow();
    }
  });

  it("accepts sixteen items and rejects seventeen", async () => {
    const json = serializeQuoteV3(await signed());
    const item = json.migration.items[0]!;
    const withItems = (count: number) => JSON.stringify({ ...json, migration: { ...json.migration, items: Array.from({ length: count }, () => item) } });
    expect(parseSignedQuoteV3(withItems(16)).migration.items).toHaveLength(16);
    expect(() => parseSignedQuoteV3(withItems(17))).toThrow();
  });

  it("returns null for anything unrecognised", () => {
    for (const text of ["{not json", "[]", "null", "7", "{}", '{"schema":"secondline.quote/9"}', '{"schema":2}']) {
      expect(quoteSchemaOf(text)).toBeNull();
    }
  });
});

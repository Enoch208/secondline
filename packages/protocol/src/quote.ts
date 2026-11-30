import { recoverTypedDataAddress, type Address, type Hex } from "viem";
import { z } from "zod";

import { escrowDomain, itemsHash, migrationTypes, type Migration, type MigrationItem } from "./typed-data";

const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/).transform((value) => value as Address);
const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/).transform((value) => value as Hex);
const signature = z.string().regex(/^0x[0-9a-fA-F]+$/).transform((value) => value as Hex);
const uint = z.string().regex(/^\d+$/).transform((value) => BigInt(value));

export const signedQuoteSchema = z.object({
  schema: z.literal("secondline.quote/1"),
  chainId: z.number().int().positive(),
  contract: address,
  migration: z.object({
    orderId: uint,
    revision: uint,
    outgoing: address,
    replacement: address,
    asset: address,
    itemsHash: hex32,
    termsHash: hex32,
    handoffHash: hex32,
    expiry: uint,
  }),
  items: z.array(z.object({ id: z.number().int().min(0).max(15), oldAmount: uint, oldDueAt: uint, newAmount: uint, newDueAt: uint })).min(1).max(16),
  replacementSig: signature,
  outgoingSig: signature.nullable(),
});

export type SignedQuote = {
  readonly chainId: number;
  readonly contract: Address;
  readonly migration: Migration;
  readonly items: readonly MigrationItem[];
  readonly replacementSig: Hex;
  readonly outgoingSig: Hex | null;
};

export function parseSignedQuote(text: string): SignedQuote {
  const parsed = signedQuoteSchema.parse(JSON.parse(text));
  if (itemsHash(parsed.items) !== parsed.migration.itemsHash) throw new Error("Quote items do not match the signed items hash.");
  return parsed;
}

export function serializeQuote(quote: SignedQuote) {
  const text = (value: bigint) => value.toString();
  const m = quote.migration;
  return {
    schema: "secondline.quote/1" as const,
    chainId: quote.chainId,
    contract: quote.contract,
    migration: { ...m, orderId: text(m.orderId), revision: text(m.revision), expiry: text(m.expiry) },
    items: quote.items.map((item) => ({ id: item.id, oldAmount: text(item.oldAmount), oldDueAt: text(item.oldDueAt), newAmount: text(item.newAmount), newDueAt: text(item.newDueAt) })),
    replacementSig: quote.replacementSig,
    outgoingSig: quote.outgoingSig,
  };
}

export function migrationTypedData(chainId: number, contract: Address, migration: Migration) {
  return { domain: escrowDomain(chainId, contract), types: migrationTypes, primaryType: "Migration" as const, message: migration };
}

export async function quoteSigners(quote: SignedQuote): Promise<{ replacement: Address; outgoing: Address | null }> {
  const typed = migrationTypedData(quote.chainId, quote.contract, quote.migration);
  const replacement = await recoverTypedDataAddress({ ...typed, signature: quote.replacementSig });
  const outgoing = quote.outgoingSig === null ? null : await recoverTypedDataAddress({ ...typed, signature: quote.outgoingSig });
  return { replacement, outgoing };
}

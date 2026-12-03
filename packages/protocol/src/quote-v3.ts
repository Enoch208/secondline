import { recoverTypedDataAddress, type Address, type Hex } from "viem";
import { z } from "zod";

import { escrowDomainV3, migrationV3Types, type MigrationV3 } from "./typed-data-v3";

const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/).transform((value) => value as Address);
const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/).transform((value) => value as Hex);
const signature = z.string().regex(/^0x[0-9a-fA-F]+$/).transform((value) => value as Hex);
const uint = z.string().regex(/^\d+$/).transform((value) => BigInt(value));

const itemSchema = z.object({
  id: z.number().int().min(0).max(15),
  version: uint,
  oldAmount: uint,
  oldDueAt: uint,
  newAmount: uint,
  newDueAt: uint,
});

export const signedQuoteV3Schema = z.object({
  schema: z.literal("secondline.quote/2"),
  chainId: z.number().int().positive(),
  contract: address,
  migration: z.object({
    orderId: uint,
    outgoing: address,
    replacement: address,
    asset: address,
    items: z.array(itemSchema).min(1).max(16),
    termsHash: hex32,
    handoffHash: hex32,
    expiry: uint,
  }),
  replacementSig: signature,
  outgoingSig: signature.nullable(),
});

export type SignedQuoteV3 = {
  readonly chainId: number;
  readonly contract: Address;
  readonly migration: MigrationV3;
  readonly replacementSig: Hex;
  readonly outgoingSig: Hex | null;
};

export function parseSignedQuoteV3(text: string): SignedQuoteV3 {
  const { schema: _schema, ...quote } = signedQuoteV3Schema.parse(JSON.parse(text));
  return quote;
}

export function quoteSchemaOf(text: string): 1 | 2 | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const schema = (value as Record<string, unknown>).schema;
  if (schema === "secondline.quote/1") return 1;
  if (schema === "secondline.quote/2") return 2;
  return null;
}

export function serializeQuoteV3(quote: SignedQuoteV3) {
  const text = (value: bigint) => value.toString();
  const m = quote.migration;
  return {
    schema: "secondline.quote/2" as const,
    chainId: quote.chainId,
    contract: quote.contract,
    migration: {
      orderId: text(m.orderId),
      outgoing: m.outgoing,
      replacement: m.replacement,
      asset: m.asset,
      items: m.items.map((item) => ({ id: item.id, version: text(item.version), oldAmount: text(item.oldAmount), oldDueAt: text(item.oldDueAt), newAmount: text(item.newAmount), newDueAt: text(item.newDueAt) })),
      termsHash: m.termsHash,
      handoffHash: m.handoffHash,
      expiry: text(m.expiry),
    },
    replacementSig: quote.replacementSig,
    outgoingSig: quote.outgoingSig,
  };
}

export function migrationV3TypedData(chainId: number, contract: Address, migration: MigrationV3) {
  return { domain: escrowDomainV3(chainId, contract), types: migrationV3Types, primaryType: "Migration" as const, message: migration };
}

export async function quoteV3Signers(quote: SignedQuoteV3): Promise<{ replacement: Address; outgoing: Address | null }> {
  const typed = migrationV3TypedData(quote.chainId, quote.contract, quote.migration);
  const replacement = await recoverTypedDataAddress({ ...typed, signature: quote.replacementSig });
  const outgoing = quote.outgoingSig === null ? null : await recoverTypedDataAddress({ ...typed, signature: quote.outgoingSig });
  return { replacement, outgoing };
}

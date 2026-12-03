import {
  type migrationTypedData,
  type migrationV3TypedData,
  parseSignedQuote,
  parseSignedQuoteV3,
  quoteSchemaOf,
  serializeQuote,
  serializeQuoteV3,
  type SignedQuote,
  type SignedQuoteV3,
} from "@secondline/protocol";
import type { Hex } from "viem";
import type { UseSignTypedDataReturnType } from "wagmi";

import type { EscrowVersion } from "./deployment";
import type { MilestoneView, OrderView } from "./order-model";
import { checkQuote, type QuoteCheck, type QuoteContext } from "./verify-quote";
import { checkQuoteV3 } from "./verify-quote-v3";

export type AnyQuote = { readonly schema: 1; readonly quote: SignedQuote } | { readonly schema: 2; readonly quote: SignedQuoteV3 };

export type MigrationSigning =
  | { readonly schema: 1; readonly typedData: ReturnType<typeof migrationTypedData> }
  | { readonly schema: 2; readonly typedData: ReturnType<typeof migrationV3TypedData> };

export type QuoteRow = {
  readonly id: number;
  readonly version: bigint | null;
  readonly oldAmount: bigint;
  readonly oldDueAt: bigint;
  readonly newAmount: bigint;
  readonly newDueAt: bigint;
};

export type VersionedQuoteContext = QuoteContext & { readonly version: EscrowVersion };

function parseKnown<T>(parse: (text: string) => T, text: string): T {
  try {
    return parse(text);
  } catch (failure) {
    throw new Error("This quote file is damaged or incomplete.", { cause: failure });
  }
}

export function parseAnyQuote(text: string): AnyQuote {
  const schema = quoteSchemaOf(text);
  if (schema === 1) return { schema, quote: parseKnown(parseSignedQuote, text) };
  if (schema === 2) return { schema, quote: parseKnown(parseSignedQuoteV3, text) };
  throw new Error("This file is not a SECONDLINE quote.");
}

export function quoteVersionProblem(q: AnyQuote, version: EscrowVersion): string | null {
  if (q.schema === 1 && version === "v3") return "This quote was made for a SECONDLINE v2 order. Ask for a quote on this v3 order.";
  if (q.schema === 2 && version === "v2") return "This quote was made for a SECONDLINE v3 order. Ask for a quote on this v2 order.";
  return null;
}

export function checkAnyQuote(q: AnyQuote, order: OrderView, milestones: readonly MilestoneView[], context: VersionedQuoteContext): QuoteCheck {
  const mismatch = quoteVersionProblem(q, context.version);
  if (mismatch !== null) return { problems: [mismatch], needsOutgoing: false, savings: 0n };
  return q.schema === 1 ? checkQuote(q.quote, order, milestones, context) : checkQuoteV3(q.quote, order, milestones, context);
}

export function quoteRows(q: AnyQuote): readonly QuoteRow[] {
  return q.schema === 1 ? q.quote.items.map((item) => ({ ...item, version: null })) : q.quote.migration.items;
}

export function serializeAnyQuote(q: AnyQuote) {
  return q.schema === 1 ? serializeQuote(q.quote) : serializeQuoteV3(q.quote);
}

export function withOutgoingSig(q: AnyQuote, outgoingSig: SignedQuote["outgoingSig"]): AnyQuote {
  return q.schema === 1 ? { schema: 1, quote: { ...q.quote, outgoingSig } } : { schema: 2, quote: { ...q.quote, outgoingSig } };
}

export function signMigration(sign: UseSignTypedDataReturnType, signing: MigrationSigning): Promise<Hex> {
  return signing.schema === 1 ? sign.mutateAsync(signing.typedData) : sign.mutateAsync(signing.typedData);
}

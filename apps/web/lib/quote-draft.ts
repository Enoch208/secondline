import { itemsHash, migrationTypedData, migrationV3TypedData, validateItemsV3, type MigrationItem, type MigrationItemV3 } from "@secondline/protocol";
import type { Address, Hex } from "viem";

import type { AnyQuote, MigrationSigning } from "./any-quote";
import type { EscrowVersion } from "./deployment";
import type { OrderView } from "./order-model";
import { maxQuoteHours } from "./verify-quote";

export type DraftItem = MigrationItem & { readonly version: bigint | null };

export type DraftTarget = { readonly version: EscrowVersion; readonly chainId: number; readonly contract: Address };

export type DraftParties = { readonly outgoing: Address; readonly replacement: Address; readonly handoffHash: Hex; readonly expiry: bigint };

export type QuoteDraft = MigrationSigning & { readonly sign: (replacementSig: Hex) => AnyQuote };

function versionedItems(items: readonly DraftItem[]): MigrationItemV3[] | null {
  const versioned = items.flatMap(({ version, ...item }) => (version === null ? [] : [{ ...item, version }]));
  return versioned.length === items.length ? versioned : null;
}

export function draftProblem(version: EscrowVersion, items: readonly DraftItem[]): string | null {
  if (version === "v2") return null;
  const versioned = versionedItems(items);
  return versioned === null ? "A milestone version could not be read. Reload the order and try again." : validateItemsV3(versioned);
}

export function quoteDraft(target: DraftTarget, order: OrderView, parties: DraftParties, items: readonly DraftItem[]): QuoteDraft | null {
  const { chainId, contract } = target;
  if (target.version === "v2") {
    const plain: MigrationItem[] = items.map((item) => ({ id: item.id, oldAmount: item.oldAmount, oldDueAt: item.oldDueAt, newAmount: item.newAmount, newDueAt: item.newDueAt }));
    const migration = {
      orderId: order.id, revision: order.revision, outgoing: parties.outgoing, replacement: parties.replacement, asset: order.asset,
      itemsHash: itemsHash(plain), termsHash: order.termsHash, handoffHash: parties.handoffHash, expiry: parties.expiry,
    };
    return {
      schema: 1,
      typedData: migrationTypedData(chainId, contract, migration),
      sign: (replacementSig) => ({ schema: 1, quote: { chainId, contract, migration, items: plain, replacementSig, outgoingSig: null } }),
    };
  }
  const versioned = versionedItems(items);
  if (versioned === null) return null;
  const migration = {
    orderId: order.id, outgoing: parties.outgoing, replacement: parties.replacement, asset: order.asset,
    items: versioned, termsHash: order.termsHash, handoffHash: parties.handoffHash, expiry: parties.expiry,
  };
  return {
    schema: 2,
    typedData: migrationV3TypedData(chainId, contract, migration),
    sign: (replacementSig) => ({ schema: 2, quote: { chainId, contract, migration, replacementSig, outgoingSig: null } }),
  };
}

export const quoteHoursError = `Enter whole hours from 1 to ${maxQuoteHours}.`;

export function quoteHours(input: string): bigint | null {
  const text = input.trim();
  if (!/^[0-9]+$/.test(text) || text.length > 4) return null;
  const hours = BigInt(text);
  return hours >= 1n && hours <= BigInt(maxQuoteHours) ? hours : null;
}

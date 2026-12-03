import { itemsHash, migrationTypedData, migrationV3Types } from "@secondline/protocol";
import { zeroHash, type Address, type Hex } from "viem";
import { describe, expect, it } from "vitest";

import { parseAnyQuote, serializeAnyQuote } from "./any-quote";
import type { OrderView } from "./order-model";
import { draftProblem, quoteDraft, quoteHours, quoteHoursError, type DraftItem } from "./quote-draft";

const outgoing: Address = "0x00000000000000000000000000000000000000a1";
const replacement: Address = "0x00000000000000000000000000000000000000b1";
const escrow: Address = "0x087780141702e87917bC1606dbEa341654a7D527";
const handoffHash: Hex = "0x1111111111111111111111111111111111111111111111111111111111111111";
const signature: Hex = "0x1234";

const order: OrderView = {
  id: 5n, customer: "0x00000000000000000000000000000000000000c1", originalProvider: outgoing, resolver: "0x00000000000000000000000000000000000000e1",
  asset: "0x0000000000000000000000000000000000000000", funded: 200n, remaining: 200n, providerAllocated: 0n, customerRefundAllocated: 0n,
  acceptBy: 500n, revision: 3n, milestoneCount: 2, terminalCount: 0, termsHash: zeroHash, status: "Active",
};

const parties = { outgoing, replacement, handoffHash, expiry: 5_000n };
const items: readonly DraftItem[] = [
  { id: 0, version: 4n, oldAmount: 100n, oldDueAt: 2_000n, newAmount: 90n, newDueAt: 9_000n },
  { id: 1, version: 7n, oldAmount: 100n, oldDueAt: 3_000n, newAmount: 100n, newDueAt: 9_000n },
];

describe("the replacement signs a quote in its escrow's own format", () => {
  it("on v3 signs the v3 domain of the deployment with each milestone's version", () => {
    const draft = quoteDraft({ version: "v3", chainId: 1990, contract: escrow }, order, parties, items);
    expect(draft?.typedData.domain).toEqual({ name: "SECONDLINE", version: "3", chainId: 1990, verifyingContract: escrow });
    expect(draft?.typedData.types).toBe(migrationV3Types);
    expect(draft?.typedData.message).toMatchObject({ items: [{ id: 0, version: 4n }, { id: 1, version: 7n }] });
  });

  it("on v3 writes a quote/2 file that reads back unchanged", () => {
    const signed = quoteDraft({ version: "v3", chainId: 1990, contract: escrow }, order, parties, items)!.sign(signature);
    expect(signed.schema).toBe(2);
    const file = serializeAnyQuote(signed);
    expect(file.schema).toBe("secondline.quote/2");
    expect(parseAnyQuote(JSON.stringify(file))).toEqual(signed);
  });

  it("on v2 keeps the revision and items hash format", () => {
    const plain = items.map(({ id, oldAmount, oldDueAt, newAmount, newDueAt }) => ({ id, oldAmount, oldDueAt, newAmount, newDueAt }));
    const draft = quoteDraft({ version: "v2", chainId: 1990, contract: escrow }, order, parties, items);
    expect(draft?.typedData).toEqual(migrationTypedData(1990, escrow, {
      orderId: 5n, revision: 3n, outgoing, replacement, asset: order.asset, itemsHash: itemsHash(plain), termsHash: zeroHash, handoffHash, expiry: 5_000n,
    }));
    const file = serializeAnyQuote(draft!.sign(signature));
    expect(file.schema).toBe("secondline.quote/1");
    expect(serializeAnyQuote(parseAnyQuote(JSON.stringify(file)))).toEqual(file);
  });

  it("on v3 refuses to draft without every milestone's version", () => {
    const unversioned = [items[0]!, { ...items[1]!, version: null }];
    expect(quoteDraft({ version: "v3", chainId: 1990, contract: escrow }, order, parties, unversioned)).toBeNull();
    expect(draftProblem("v3", unversioned)).toBe("A milestone version could not be read. Reload the order and try again.");
  });

  it("on v3 refuses a raised budget before anything is signed", () => {
    const raised = [{ ...items[0]!, newAmount: 101n }];
    expect(draftProblem("v3", raised)).toBe("A replacement cannot raise a milestone budget in v3.");
    expect(draftProblem("v3", items)).toBeNull();
    expect(draftProblem("v2", raised)).toBeNull();
  });
});

describe("quoteHours", () => {
  it("accepts whole hours from 1 to 168", () => {
    expect(quoteHours("1")).toBe(1n);
    expect(quoteHours(" 24 ")).toBe(24n);
    expect(quoteHours("168")).toBe(168n);
  });

  it("rejects everything else without falling back", () => {
    for (const input of ["", "  ", "0", "169", "-1", "1.5", "1e2", "0x10", "abc", "٣", "24h", "+5"]) {
      expect(quoteHours(input)).toBeNull();
    }
  });

  it("explains the range", () => {
    expect(quoteHoursError).toBe("Enter whole hours from 1 to 168.");
  });
});

import { parseEther, zeroAddress, type Hex } from "viem";
import { describe, expect, it } from "vitest";

import { escrowAbi } from "../src/abi";
import { commitment } from "../src/canonical";
import { migrationTypedData } from "../src/quote";
import { itemsHash, type MigrationItem } from "../src/typed-data";
import { actors, chainNow, confirm, createdOrderId, escrow, publicClient, read, testClient, walletOf } from "./chain";

const call = { address: escrow ?? zeroAddress, abi: escrowAbi } as const;
const units = (value: string) => parseEther(value);
const scope = (title: string) => commitment({ title, scope: `${title} scope`, salt: "0x0123456789abcdef0123456789abcdef" });

async function fundedOrder(): Promise<{ id: bigint; termsHash: Hex }> {
  const now = await chainNow();
  const termsHash = commitment({ order: "e2e", at: Number(now) });
  const input = {
    provider: actors.providerA.address, resolver: actors.resolver.address, asset: zeroAddress, acceptBy: now + 600n, termsHash,
    milestones: [
      { amount: units("40"), dueAt: now + 3_600n, scopeHash: scope("M1") },
      { amount: units("60"), dueAt: now + 7_200n, scopeHash: scope("M2") },
    ],
  };
  const id = await createdOrderId(await walletOf("customer").writeContract({ ...call, functionName: "createOrder", args: [input], value: units("100") }));
  await confirm(await walletOf("providerA").writeContract({ ...call, functionName: "acceptOrder", args: [id] }));
  await confirm(await walletOf("providerA").writeContract({ ...call, functionName: "submitMilestone", args: [id, 0, commitment({ evidence: "M1" })] }));
  await confirm(await walletOf("customer").writeContract({ ...call, functionName: "approveMilestone", args: [id, 0] }));
  return { id, termsHash };
}

async function quoteFor(id: bigint, termsHash: Hex, expiryFrom: bigint) {
  const order = await read.order(id);
  const m2 = await read.milestone(id, 1);
  const items: MigrationItem[] = [{ id: 1, oldAmount: m2.amount, oldDueAt: m2.dueAt, newAmount: units("50"), newDueAt: expiryFrom + 86_400n }];
  const migration = {
    orderId: id, revision: order.revision, outgoing: actors.providerA.address, replacement: actors.providerB.address, asset: zeroAddress,
    itemsHash: itemsHash(items), termsHash, handoffHash: commitment({ handoff: id.toString() }), expiry: expiryFrom + 3_600n,
  };
  const typed = migrationTypedData(await publicClient.getChainId(), call.address, migration);
  return { migration, items, typed, replacementSig: await actors.providerB.signTypedData(typed) };
}

async function finish(id: bigint) {
  await confirm(await walletOf("providerB").writeContract({ ...call, functionName: "submitMilestone", args: [id, 1, commitment({ evidence: "M2" })] }));
  await confirm(await walletOf("customer").writeContract({ ...call, functionName: "approveMilestone", args: [id, 1] }));
}

describe.skipIf(escrow === undefined)("spec §5.1 on a local chain", () => {
  it("delegates M2 with both signatures and conserves every unit", async () => {
    const { id, termsHash } = await fundedOrder();
    const quote = await quoteFor(id, termsHash, await chainNow());
    const outgoingSig = await actors.providerA.signTypedData(quote.typed);
    const before = await read.order(id);
    await confirm(await walletOf("customer").writeContract({ ...call, functionName: "migrate", args: [quote.migration, quote.items, quote.replacementSig, outgoingSig] }));
    const moved = await read.milestone(id, 1);
    expect(moved.assignee).toBe(actors.providerB.address);
    expect((await read.order(id)).revision).toBe(before.revision + 1n);
    await finish(id);
    const after = await read.order(id);
    expect(after.status).toBe(2);
    expect(after.remaining).toBe(0n);
    expect(after.providerAllocated).toBe(units("90"));
    expect(after.customerRefundAllocated).toBe(units("10"));
    expect(after.funded).toBe(after.remaining + after.providerAllocated + after.customerRefundAllocated);
  });

  it("refuses a delegation without the outgoing signature before the cutoff", async () => {
    const { id, termsHash } = await fundedOrder();
    const quote = await quoteFor(id, termsHash, await chainNow());
    await expect(
      publicClient.simulateContract({ ...call, account: actors.customer.address, functionName: "migrate", args: [quote.migration, quote.items, quote.replacementSig, "0x"] }),
    ).rejects.toThrow();
  });

  it("recovers overdue work without the outgoing provider after due + grace", async () => {
    const { id, termsHash } = await fundedOrder();
    const grace = await publicClient.readContract({ ...call, functionName: "gracePeriod" });
    const m2 = await read.milestone(id, 1);
    await testClient.setNextBlockTimestamp({ timestamp: m2.dueAt + grace });
    await testClient.mine({ blocks: 1 });
    const quote = await quoteFor(id, termsHash, await chainNow());
    await confirm(await walletOf("customer").writeContract({ ...call, functionName: "migrate", args: [quote.migration, quote.items, quote.replacementSig, "0x"] }));
    await finish(id);
    expect((await read.order(id)).customerRefundAllocated).toBe(units("10"));
  });

  it("pays every credit out through withdraw only", async () => {
    const owed = await read.claimable(actors.providerB.address);
    expect(owed > 0n).toBe(true);
    const balance = await publicClient.getBalance({ address: actors.providerB.address });
    const receipt = await confirm(await walletOf("providerB").writeContract({ ...call, functionName: "withdraw", args: [zeroAddress] }));
    const gas = receipt.gasUsed * receipt.effectiveGasPrice;
    expect(await publicClient.getBalance({ address: actors.providerB.address })).toBe(balance + owed - gas);
    expect(await read.claimable(actors.providerB.address)).toBe(0n);
  });
});

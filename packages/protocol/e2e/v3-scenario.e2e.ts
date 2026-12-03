import { describe, expect, it } from "vitest";

import { actors, chainNow, confirm, escrowV3, publicClient, readV3, testClient, tokenAddress, walletOf } from "./chain";
import { acceptAndApproveFirst, asset, call, disputeM2, finishAsB, fundedTokenOrder, migrationFor, settlementFor, units } from "./v3-flows";

async function readyOrder() {
  const order = await fundedTokenOrder([units(40), units(60)]);
  await acceptAndApproveFirst(order.id);
  return order;
}

describe.skipIf(escrowV3 === undefined || tokenAddress === undefined)("v3 token escrow on a local chain", () => {
  it("delegates M2 with typed items and conserves every unit", async () => {
    const { id, termsHash } = await readyOrder();
    const quote = await migrationFor(id, termsHash, units(50), await chainNow());
    const before = await readV3.order(id);
    const versionBefore = (await readV3.milestone(id, 1)).version;
    await confirm(await walletOf("customer").writeContract({ ...call, functionName: "migrate", args: [quote.migration, quote.replacementSig, quote.outgoingSig] }));
    const moved = await readV3.milestone(id, 1);
    expect(moved.assignee).toBe(actors.providerB.address);
    expect(moved.version).toBe(versionBefore + 1n);
    expect((await readV3.order(id)).revision).toBe(before.revision + 1n);
    await finishAsB(id);
    const after = await readV3.order(id);
    expect(after.status).toBe(2);
    expect(after.remaining).toBe(0n);
    expect(after.providerAllocated).toBe(units(90));
    expect(after.customerRefundAllocated).toBe(units(10));
    expect(after.funded).toBe(after.remaining + after.providerAllocated + after.customerRefundAllocated);
  });

  it("refuses a delegation without the outgoing signature before the cutoff", async () => {
    const { id, termsHash } = await readyOrder();
    const quote = await migrationFor(id, termsHash, units(50), await chainNow());
    await expect(
      publicClient.simulateContract({ ...call, account: actors.customer.address, functionName: "migrate", args: [quote.migration, quote.replacementSig, "0x"] }),
    ).rejects.toThrow();
  });

  it("recovers overdue work without the outgoing provider", async () => {
    const { id, termsHash } = await readyOrder();
    const grace = await publicClient.readContract({ ...call, functionName: "gracePeriod" });
    const m2 = await readV3.milestone(id, 1);
    await testClient.setNextBlockTimestamp({ timestamp: m2.dueAt + grace });
    await testClient.mine({ blocks: 1 });
    const quote = await migrationFor(id, termsHash, units(50), await chainNow());
    await confirm(await walletOf("customer").writeContract({ ...call, functionName: "migrate", args: [quote.migration, quote.replacementSig, "0x"] }));
    await finishAsB(id);
    expect((await readV3.order(id)).customerRefundAllocated).toBe(units(10));
  });

  it("pays credit out through withdraw and withdrawTo", async () => {
    const owedB = await readV3.claimable(actors.providerB.address);
    expect(owedB > 0n).toBe(true);
    const balanceB = await readV3.balance(actors.providerB.address);
    await confirm(await walletOf("providerB").writeContract({ ...call, functionName: "withdraw", args: [asset] }));
    expect(await readV3.balance(actors.providerB.address)).toBe(balanceB + owedB);
    expect(await readV3.claimable(actors.providerB.address)).toBe(0n);
    const owedC = await readV3.claimable(actors.customer.address);
    expect(owedC > 0n).toBe(true);
    const balanceR = await readV3.balance(actors.resolver.address);
    await confirm(await walletOf("customer").writeContract({ ...call, functionName: "withdrawTo", args: [asset, actors.resolver.address] }));
    expect(await readV3.balance(actors.resolver.address)).toBe(balanceR + owedC);
    expect(await readV3.claimable(actors.customer.address)).toBe(0n);
    expect(await readV3.shortfall()).toBe(0n);
  });

  it("funds a token order with an exact approval", async () => {
    const heldBefore = await readV3.balance(call.address);
    const { id } = await fundedTokenOrder([units(3), units(4)]);
    expect(await readV3.allowance(actors.customer.address)).toBe(0n);
    expect(await readV3.balance(call.address)).toBe(heldBefore + units(7));
    expect((await readV3.order(id)).funded).toBe(units(7));
  });

  it("settles a stalled dispute evenly after the resolution period", async () => {
    const { id } = await readyOrder();
    await disputeM2(id);
    await expect(
      publicClient.simulateContract({ ...call, account: actors.customer.address, functionName: "settleStalledDispute", args: [id, 1] }),
    ).rejects.toThrow();
    await testClient.increaseTime({ seconds: 61 });
    await testClient.mine({ blocks: 1 });
    await confirm(await walletOf("customer").writeContract({ ...call, functionName: "settleStalledDispute", args: [id, 1] }));
    const order = await readV3.order(id);
    expect(order.providerAllocated).toBe(units(40) + units(30));
    expect(order.customerRefundAllocated).toBe(units(30));
    expect(order.remaining).toBe(0n);
  });

  it("lets the provider submit a customer-signed settlement", async () => {
    const { id } = await readyOrder();
    await disputeM2(id);
    const { settlement, customerSig } = await settlementFor(id, units(45), await chainNow());
    await confirm(await walletOf("providerA").writeContract({ ...call, functionName: "resolveMutually", args: [settlement, customerSig] }));
    const order = await readV3.order(id);
    expect(order.providerAllocated).toBe(units(40) + units(45));
    expect(order.customerRefundAllocated).toBe(units(15));
    expect(order.status).toBe(2);
  });
});

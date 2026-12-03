import { writeFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { parseEther, type Hash } from "viem";
import { describe, expect, it } from "vitest";

import { commitment } from "../src/canonical";
import { actors, approveExact, chain, chainNow, confirm, createdOrderIdV3, escrowV3, publicClient, readV3, tokenAddress, walletOf } from "./chain";
import { asset, call, migrationFor, scope, type Gas } from "./v3-flows";

const measured: Gas = {
  approve: 46_368n, create: 427_207n, accept: 69_061n, submit: 90_111n, approveMilestone: 106_652n,
  migrate: 143_280n, withdraw: 69_746n, withdrawTo: 48_557n,
};
const gas: Gas = Object.fromEntries(Object.entries(measured).map(([name, used]) => [name, (used ?? 0n) * 2n]));
const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
const requested = process.env.SECONDLINE_SMOKE_RECORD;
const record = requested === undefined ? undefined : isAbsolute(requested) ? requested : resolve(repoRoot, requested);
const steps: { step: string; tx: Hash; gasUsed: string }[] = [];
const cent = 10_000n;

async function step(name: string, hash: Hash) {
  const receipt = await confirm(hash);
  steps.push({ step: name, tx: hash, gasUsed: receipt.gasUsed.toString() });
}

async function topUp(name: "providerA" | "providerB") {
  const balance = await publicClient.getBalance({ address: actors[name].address });
  if (balance >= parseEther("0.001")) return;
  await step(`gas top-up for ${name}`, await walletOf("customer").sendTransaction({ to: actors[name].address, value: parseEther("0.002") }));
}

describe.skipIf(process.env.SECONDLINE_E2E_CHAIN === undefined || escrowV3 === undefined || tokenAddress === undefined || record === undefined)("v3 token handoff smoke", () => {
  it("delegates an unfinished milestone with both signatures and pays out through withdraw", async () => {
    await topUp("providerA");
    await topUp("providerB");
    const now = await chainNow();
    const termsHash = commitment({ smoke: Number(now), v: 3 });
    const input = {
      provider: actors.providerA.address, resolver: actors.resolver.address, asset, acceptBy: now + 3_600n, termsHash,
      milestones: [
        { amount: cent, dueAt: now + 7_200n, scopeHash: scope("smoke M1") },
        { amount: cent, dueAt: now + 10_800n, scopeHash: scope("smoke M2") },
      ],
    };
    await step("approve exact", await approveExact("customer", 2n * cent, gas.approve));
    const createHash = await walletOf("customer").writeContract({ ...call, functionName: "createOrder", args: [input], gas: gas.create });
    const id = await createdOrderIdV3(createHash);
    await step("create and fund", createHash);
    expect(await readV3.allowance(actors.customer.address)).toBe(0n);
    await step("provider A accepts", await walletOf("providerA").writeContract({ ...call, functionName: "acceptOrder", args: [id], gas: gas.accept }));
    await step("A submits M1", await walletOf("providerA").writeContract({ ...call, functionName: "submitMilestone", args: [id, 0, commitment({ evidence: 1 })], gas: gas.submit }));
    await step("customer approves M1", await walletOf("customer").writeContract({ ...call, functionName: "approveMilestone", args: [id, 0], gas: gas.approveMilestone }));
    const quote = await migrationFor(id, termsHash, cent / 2n, now);
    await step("customer executes handoff", await walletOf("customer").writeContract({ ...call, functionName: "migrate", args: [quote.migration, quote.replacementSig, quote.outgoingSig], gas: gas.migrate }));
    expect((await readV3.milestone(id, 1)).assignee).toBe(actors.providerB.address);
    await step("B submits M2", await walletOf("providerB").writeContract({ ...call, functionName: "submitMilestone", args: [id, 1, commitment({ evidence: 2 })], gas: gas.submit }));
    await step("customer approves M2", await walletOf("customer").writeContract({ ...call, functionName: "approveMilestone", args: [id, 1], gas: gas.approveMilestone }));
    await step("A withdraws", await walletOf("providerA").writeContract({ ...call, functionName: "withdraw", args: [asset], gas: gas.withdraw }));
    await step("B withdraws", await walletOf("providerB").writeContract({ ...call, functionName: "withdraw", args: [asset], gas: gas.withdraw }));
    await step("customer withdraws to itself", await walletOf("customer").writeContract({ ...call, functionName: "withdrawTo", args: [asset, actors.customer.address], gas: gas.withdrawTo }));
    const final = await readV3.order(id);
    expect(final.remaining).toBe(0n);
    expect(final.providerAllocated).toBe(cent + cent / 2n);
    expect(final.customerRefundAllocated).toBe(cent / 2n);
    expect(await readV3.shortfall()).toBe(0n);
    writeFileSync(record ?? "", `${JSON.stringify({ chainId: chain.id, escrow: call.address, asset, orderId: id.toString(), recordedAt: new Date().toISOString(), steps }, null, 2)}\n`);
  }, 600_000);
});

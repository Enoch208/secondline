import { writeFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { parseEther, zeroAddress, type Hash } from "viem";
import { describe, expect, it } from "vitest";

import { escrowAbi } from "../src/abi";
import { commitment } from "../src/canonical";
import { migrationTypedData } from "../src/quote";
import { itemsHash, type MigrationItem } from "../src/typed-data";
import { actors, chain, chainNow, confirm, createdOrderId, escrow, publicClient, read, walletOf } from "./chain";

const call = { address: escrow ?? zeroAddress, abi: escrowAbi } as const;
const asCustomer = { ...call, gas: 800_000n } as const;
const asProvider = { ...call, gas: 250_000n } as const;
const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
const requested = process.env.SECONDLINE_SMOKE_RECORD;
const record = requested === undefined ? undefined : isAbsolute(requested) ? requested : resolve(repoRoot, requested);
const steps: { step: string; tx: Hash }[] = [];

async function step(name: string, hash: Hash) {
  await confirm(hash);
  steps.push({ step: name, tx: hash });
}

async function topUp(name: "providerA" | "providerB") {
  const balance = await publicClient.getBalance({ address: actors[name].address });
  if (balance >= parseEther("0.001")) return;
  await step(`gas top-up for ${name}`, await walletOf("customer").sendTransaction({ to: actors[name].address, value: parseEther("0.002") }));
}

describe.skipIf(escrow === undefined || record === undefined)("public-chain handoff smoke", () => {
  it("delegates an unfinished milestone with both signatures and settles once", async () => {
    await topUp("providerA");
    await topUp("providerB");
    const now = await chainNow();
    const input = {
      provider: actors.providerA.address, resolver: actors.resolver.address, asset: zeroAddress, acceptBy: now + 3_600n,
      termsHash: commitment({ smoke: Number(now) }),
      milestones: [
        { amount: parseEther("0.004"), dueAt: now + 7_200n, scopeHash: commitment({ milestone: 1, smoke: Number(now) }) },
        { amount: parseEther("0.006"), dueAt: now + 10_800n, scopeHash: commitment({ milestone: 2, smoke: Number(now) }) },
      ],
    };
    const createHash = await walletOf("customer").writeContract({ ...asCustomer, functionName: "createOrder", args: [input], value: parseEther("0.01") });
    const id = await createdOrderId(createHash);
    steps.push({ step: "create and fund", tx: createHash });
    await step("provider A accepts", await walletOf("providerA").writeContract({ ...asProvider, functionName: "acceptOrder", args: [id] }));
    await step("A submits M1", await walletOf("providerA").writeContract({ ...asProvider, functionName: "submitMilestone", args: [id, 0, commitment({ evidence: 1 })] }));
    await step("customer approves M1", await walletOf("customer").writeContract({ ...asCustomer, functionName: "approveMilestone", args: [id, 0] }));
    const order = await read.order(id);
    const m2 = await read.milestone(id, 1);
    const items: MigrationItem[] = [{ id: 1, oldAmount: m2.amount, oldDueAt: m2.dueAt, newAmount: parseEther("0.005"), newDueAt: now + 86_400n }];
    const migration = {
      orderId: id, revision: order.revision, outgoing: actors.providerA.address, replacement: actors.providerB.address, asset: zeroAddress,
      itemsHash: itemsHash(items), termsHash: input.termsHash, handoffHash: commitment({ handoff: id.toString() }), expiry: now + 3_600n,
    };
    const typed = migrationTypedData(chain.id, call.address, migration);
    const replacementSig = await actors.providerB.signTypedData(typed);
    const outgoingSig = await actors.providerA.signTypedData(typed);
    await step("customer executes handoff", await walletOf("customer").writeContract({ ...asCustomer, functionName: "migrate", args: [migration, items, replacementSig, outgoingSig] }));
    expect((await read.milestone(id, 1)).assignee).toBe(actors.providerB.address);
    await step("B submits M2", await walletOf("providerB").writeContract({ ...asProvider, functionName: "submitMilestone", args: [id, 1, commitment({ evidence: 2 })] }));
    await step("customer approves M2", await walletOf("customer").writeContract({ ...asCustomer, functionName: "approveMilestone", args: [id, 1] }));
    await step("B withdraws", await walletOf("providerB").writeContract({ ...asProvider, functionName: "withdraw", args: [zeroAddress] }));
    const final = await read.order(id);
    expect(final.remaining).toBe(0n);
    expect(final.providerAllocated).toBe(parseEther("0.009"));
    expect(final.customerRefundAllocated).toBe(parseEther("0.001"));
    writeFileSync(record ?? "", `${JSON.stringify({ chainId: chain.id, escrow: call.address, orderId: id.toString(), recordedAt: new Date().toISOString(), steps }, null, 2)}\n`);
  }, 600_000);
});

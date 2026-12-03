import { zeroAddress, type Hex } from "viem";

import { escrowV3Abi } from "../src/abi-v3";
import { commitment } from "../src/canonical";
import { migrationV3TypedData } from "../src/quote-v3";
import { settlementV3TypedData } from "../src/settlement-v3";
import type { MigrationV3, SettlementV3 } from "../src/typed-data-v3";
import { actors, approveExact, chain, chainNow, confirm, createdOrderIdV3, escrowV3, readV3, tokenAddress, walletOf } from "./chain";

export const call = { address: escrowV3 ?? zeroAddress, abi: escrowV3Abi } as const;
export const asset = tokenAddress ?? zeroAddress;
export const units = (whole: number) => BigInt(whole) * 1_000_000n;
export const scope = (title: string) => commitment({ title, scope: `${title} scope`, salt: "0x0123456789abcdef0123456789abcdef" });

export type Gas = { readonly [name: string]: bigint | undefined };

const limit = (gas: Gas | undefined, name: string) => (gas?.[name] === undefined ? {} : { gas: gas[name] });

export async function fundedTokenOrder(amounts: readonly [bigint, bigint], gas?: Gas): Promise<{ id: bigint; termsHash: Hex; createHash: Hex }> {
  const now = await chainNow();
  const termsHash = commitment({ order: "e2e-v3", at: Number(now) });
  const total = amounts[0] + amounts[1];
  const input = {
    provider: actors.providerA.address, resolver: actors.resolver.address, asset, acceptBy: now + 600n, termsHash,
    milestones: [
      { amount: amounts[0], dueAt: now + 3_600n, scopeHash: scope("M1") },
      { amount: amounts[1], dueAt: now + 7_200n, scopeHash: scope("M2") },
    ],
  };
  await confirm(await approveExact("customer", total, gas?.approve));
  const createHash = await walletOf("customer").writeContract({ ...call, functionName: "createOrder", args: [input], ...limit(gas, "create") });
  return { id: await createdOrderIdV3(createHash), termsHash, createHash };
}

export async function acceptAndApproveFirst(id: bigint) {
  await confirm(await walletOf("providerA").writeContract({ ...call, functionName: "acceptOrder", args: [id] }));
  await confirm(await walletOf("providerA").writeContract({ ...call, functionName: "submitMilestone", args: [id, 0, commitment({ evidence: "M1" })] }));
  await confirm(await walletOf("customer").writeContract({ ...call, functionName: "approveMilestone", args: [id, 0] }));
}

export async function migrationFor(id: bigint, termsHash: Hex, newAmount: bigint, from: bigint) {
  const m2 = await readV3.milestone(id, 1);
  const migration: MigrationV3 = {
    orderId: id, outgoing: actors.providerA.address, replacement: actors.providerB.address, asset, termsHash,
    items: [{ id: 1, version: m2.version, oldAmount: m2.amount, oldDueAt: m2.dueAt, newAmount, newDueAt: from + 86_400n }],
    handoffHash: commitment({ handoff: id.toString() }), expiry: from + 3_600n,
  };
  const typed = migrationV3TypedData(chain.id, call.address, migration);
  return { migration, typed, replacementSig: await actors.providerB.signTypedData(typed), outgoingSig: await actors.providerA.signTypedData(typed) };
}

export async function finishAsB(id: bigint, gas?: Gas) {
  await confirm(await walletOf("providerB").writeContract({ ...call, functionName: "submitMilestone", args: [id, 1, commitment({ evidence: "M2" })], ...limit(gas, "submit") }));
  await confirm(await walletOf("customer").writeContract({ ...call, functionName: "approveMilestone", args: [id, 1], ...limit(gas, "approveMilestone") }));
}

export async function disputeM2(id: bigint) {
  await confirm(await walletOf("providerA").writeContract({ ...call, functionName: "submitMilestone", args: [id, 1, commitment({ evidence: "M2 late" })] }));
  await confirm(await walletOf("customer").writeContract({ ...call, functionName: "disputeMilestone", args: [id, 1, commitment({ reason: "M2" })] }));
}

export async function settlementFor(id: bigint, providerAmount: bigint, expiryFrom: bigint) {
  const milestone = await readV3.milestone(id, 1);
  const settlement: SettlementV3 = { orderId: id, milestoneId: 1, version: milestone.version, asset, providerAmount, resolutionHash: commitment({ resolution: id.toString() }), expiry: expiryFrom + 3_600n };
  return { settlement, customerSig: await actors.customer.signTypedData(settlementV3TypedData(chain.id, call.address, settlement)) };
}

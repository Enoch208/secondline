import { escrowAbi, escrowCommonAbi, escrowV3Abi } from "@secondline/protocol";
import { getAbiItem, type Address, type PublicClient } from "viem";

import type { EscrowTarget } from "./deployment";

export const SCAN_CHUNK = 9_000n;

type Range = { readonly fromBlock: bigint; readonly toBlock: bigint };

export function ranges(fromBlock: bigint, head: bigint): Range[] {
  const out: Range[] = [];
  for (let start = fromBlock; start <= head; start += SCAN_CHUNK) {
    const end = start + SCAN_CHUNK - 1n;
    out.push({ fromBlock: start, toBlock: end > head ? head : end });
  }
  return out;
}

export async function participantOrderIds(client: PublicClient, target: EscrowTarget, account: Address): Promise<bigint[]> {
  const head = await client.getBlockNumber();
  const escrow = target.address;
  const created = getAbiItem({ abi: escrowCommonAbi, name: "OrderCreated" });
  const reassigned = getAbiItem({ abi: escrowCommonAbi, name: "MilestoneReassigned" });
  const ids = new Set<bigint>();
  for (const range of ranges(target.fromBlock, head)) {
    const batches = await Promise.all([
      client.getLogs({ address: escrow, event: created, args: { customer: account }, ...range }),
      client.getLogs({ address: escrow, event: created, args: { provider: account }, ...range }),
      client.getLogs({ address: escrow, event: reassigned, args: { newAssignee: account }, ...range }),
      client.getLogs({ address: escrow, event: reassigned, args: { oldAssignee: account }, ...range }),
    ]);
    for (const log of batches.flat()) {
      if (log.args.orderId !== undefined) ids.add(log.args.orderId);
    }
  }
  return [...ids].sort((left, right) => (left > right ? -1 : 1));
}

export type TimelineEntry = {
  readonly key: string;
  readonly name: string;
  readonly blockNumber: bigint;
  readonly transactionHash: `0x${string}`;
  readonly revision: bigint | null;
};

function contractEvents(client: PublicClient, target: EscrowTarget, range: Range) {
  return target.version === "v2"
    ? client.getContractEvents({ address: target.address, abi: escrowAbi, ...range })
    : client.getContractEvents({ address: target.address, abi: escrowV3Abi, ...range });
}

export async function orderTimeline(client: PublicClient, target: EscrowTarget, orderId: bigint): Promise<TimelineEntry[]> {
  const head = await client.getBlockNumber();
  const entries = new Map<string, TimelineEntry>();
  for (const range of ranges(target.fromBlock, head)) {
    const logs = await contractEvents(client, target, range);
    for (const log of logs) {
      const args: Record<string, unknown> = log.args;
      if (args.orderId !== orderId) continue;
      const key = `${log.transactionHash}:${log.logIndex}`;
      const revision = typeof args.revision === "bigint" ? args.revision : null;
      entries.set(key, { key, name: log.eventName, blockNumber: log.blockNumber, transactionHash: log.transactionHash, revision });
    }
  }
  return [...entries.values()].sort((a, b) => (a.blockNumber === b.blockNumber ? 0 : a.blockNumber < b.blockNumber ? -1 : 1));
}

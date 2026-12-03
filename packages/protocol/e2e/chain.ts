import { createPublicClient, createTestClient, createWalletClient, getAddress, http, parseEventLogs, type Address, type Hash } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { readFileSync } from "node:fs";

import { escrowAbi } from "../src/abi";
import { escrowV3Abi } from "../src/abi-v3";
import { chainById, localChain } from "../src/chains";

export const chain = chainById(Number(process.env.SECONDLINE_E2E_CHAIN ?? localChain.id)) ?? localChain;
export const rpc = process.env.SECONDLINE_E2E_RPC ?? chain.rpcUrls.default.http[0] ?? "http://127.0.0.1:8545";
export const escrow: Address | undefined = process.env.SECONDLINE_E2E_ESCROW === undefined ? undefined : getAddress(process.env.SECONDLINE_E2E_ESCROW.toLowerCase());

function addressFrom(name: string): Address | undefined {
  const value = process.env[name];
  return value === undefined ? undefined : getAddress(value.toLowerCase());
}

export const escrowV3: Address | undefined = addressFrom("SECONDLINE_E2E_ESCROW_V3");
export const tokenAddress: Address | undefined = addressFrom("SECONDLINE_E2E_TOKEN");

const anvilKeys = {
  customer: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  providerA: "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  resolver: "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
  providerB: "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6",
} as const;

type ActorName = keyof typeof anvilKeys;
type Key = `0x${string}`;

function isKey(value: unknown): value is Key {
  return typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value);
}

function loadKeys(): Record<ActorName, Key> {
  const file = process.env.SECONDLINE_E2E_ACTORS;
  if (file === undefined) {
    if (chain.id !== localChain.id) throw new Error("Public chains need SECONDLINE_E2E_ACTORS pointing at throwaway test wallets.");
    return anvilKeys;
  }
  const record: Record<string, unknown> = JSON.parse(readFileSync(file, "utf8"));
  const pick = (name: ActorName): Key => {
    const value = record[name];
    if (!isKey(value)) throw new Error(`Actors file is missing a key for ${name}.`);
    return value;
  };
  return { customer: pick("customer"), providerA: pick("providerA"), resolver: pick("resolver"), providerB: pick("providerB") };
}

const keys = loadKeys();

export const actors = Object.fromEntries(Object.entries(keys).map(([name, key]) => [name, privateKeyToAccount(key)])) as {
  readonly [name in ActorName]: ReturnType<typeof privateKeyToAccount>;
};

export const publicClient = createPublicClient({ chain, transport: http(rpc) });
export const testClient = createTestClient({ chain, mode: "anvil", transport: http(rpc) });

export function walletOf(name: ActorName) {
  return createWalletClient({ chain, transport: http(rpc), account: actors[name] });
}

export async function confirm(hash: Hash) {
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`Reverted: ${hash}`);
  return receipt;
}

export async function createdOrderId(hash: Hash): Promise<bigint> {
  const receipt = await confirm(hash);
  const [created] = parseEventLogs({ abi: escrowAbi, logs: receipt.logs, eventName: "OrderCreated" });
  if (created === undefined) throw new Error("No OrderCreated event");
  return created.args.orderId;
}

export async function chainNow(): Promise<bigint> {
  const latest = (await publicClient.getBlock()).timestamp;
  const wall = BigInt(Math.floor(Date.now() / 1000));
  return latest > wall ? latest : wall;
}

function target(): Address {
  if (escrow === undefined) throw new Error("Set SECONDLINE_E2E_ESCROW");
  return escrow;
}

export const read = {
  order: (id: bigint) => publicClient.readContract({ address: target(), abi: escrowAbi, functionName: "getOrder", args: [id] }),
  milestone: (id: bigint, m: number) => publicClient.readContract({ address: target(), abi: escrowAbi, functionName: "getMilestone", args: [id, m] }),
  claimable: (who: Address) => publicClient.readContract({ address: target(), abi: escrowAbi, functionName: "claimable", args: ["0x0000000000000000000000000000000000000000", who] }),
};

function targetV3(): Address {
  if (escrowV3 === undefined) throw new Error("Set SECONDLINE_E2E_ESCROW_V3");
  return escrowV3;
}

function tokenTarget(): Address {
  if (tokenAddress === undefined) throw new Error("Set SECONDLINE_E2E_TOKEN");
  return tokenAddress;
}

const erc20Abi = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "account", type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "allowance", stateMutability: "view", inputs: [{ name: "owner", type: "address" }, { name: "spender", type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ name: "spender", type: "address" }, { name: "value", type: "uint256" }], outputs: [{ type: "bool" }] },
] as const;

export const tokenCall = { address: tokenAddress ?? "0x0000000000000000000000000000000000000000", abi: erc20Abi } as const;

export const readV3 = {
  order: (id: bigint) => publicClient.readContract({ address: targetV3(), abi: escrowV3Abi, functionName: "getOrder", args: [id] }),
  milestone: (id: bigint, m: number) => publicClient.readContract({ address: targetV3(), abi: escrowV3Abi, functionName: "getMilestone", args: [id, m] }),
  claimable: (who: Address) => publicClient.readContract({ address: targetV3(), abi: escrowV3Abi, functionName: "claimable", args: [tokenTarget(), who] }),
  shortfall: () => publicClient.readContract({ address: targetV3(), abi: escrowV3Abi, functionName: "shortfall", args: [tokenTarget()] }),
  balance: (who: Address) => publicClient.readContract({ ...tokenCall, address: tokenTarget(), functionName: "balanceOf", args: [who] }),
  allowance: (who: Address) => publicClient.readContract({ ...tokenCall, address: tokenTarget(), functionName: "allowance", args: [who, targetV3()] }),
};

export async function createdOrderIdV3(hash: Hash): Promise<bigint> {
  const receipt = await confirm(hash);
  const [created] = parseEventLogs({ abi: escrowV3Abi, logs: receipt.logs, eventName: "OrderCreated" });
  if (created === undefined) throw new Error("No OrderCreated event");
  return created.args.orderId;
}

export async function approveExact(name: "customer", amount: bigint, gas?: bigint): Promise<Hash> {
  return walletOf(name).writeContract({ ...tokenCall, address: tokenTarget(), functionName: "approve", args: [targetV3(), amount], ...(gas === undefined ? {} : { gas }) });
}

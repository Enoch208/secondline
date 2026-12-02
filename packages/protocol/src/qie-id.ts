import { getAddress, isAddress, zeroAddress, type Address, type Hex } from "viem";

export const qieIdChainId = 1990;

export const qieIdStores = [
  { address: "0x8777d01d509D0eA71FB38F88F79867da558d5018", implementation: "0x9d0078468DAf5A62cea521f2C498E71379B997cD" },
  { address: "0xCFBcBCA93c607590b211c81C7DBcdbd7eD6CC6ED", implementation: "0x53b0aB58E4880971A7Fbe4E2B665E28573Cf60DF" },
] as const satisfies readonly { readonly address: Address; readonly implementation: Address }[];

export const eip1967ImplementationSlot: Hex = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";

export const qieIdDefaultName: Address = "0x76ec8ed377cC0d36D1B48027ac7892Ec6799171E";
export const qieIdWalletRegistry: Address = "0x1D69d75AD7b77b91C3760F84faC52E651710f62e";

export const qieIdRecordStoreAbi = [
  { type: "function", name: "resolveCurrency", stateMutability: "view", inputs: [{ name: "domain_", type: "string" }, { name: "currency_", type: "string" }], outputs: [{ type: "address" }] },
  { type: "function", name: "resolveMetadata", stateMutability: "view", inputs: [{ name: "domain_", type: "string" }, { name: "key_", type: "string" }], outputs: [{ type: "string" }] },
] as const;

export const qieIdDefaultNameAbi = [
  { type: "function", name: "resolve", stateMutability: "view", inputs: [{ name: "owner_", type: "address" }], outputs: [{ type: "string" }] },
] as const;

export const qieIdWalletRegistryAbi = [
  { type: "function", name: "userDomain", stateMutability: "view", inputs: [{ name: "owner", type: "address" }], outputs: [{ type: "string" }] },
] as const;

export type QieIdReader = {
  readonly implementation: (store: Address) => Promise<Address | null>;
  readonly currency: (store: Address, name: string) => Promise<Address | null>;
  readonly metadata: (store: Address, name: string) => Promise<string | null>;
  readonly defaultName: (owner: Address) => Promise<string | null>;
  readonly walletDomain: (owner: Address) => Promise<string | null>;
};

const namePattern = /^[a-z0-9_-]{1,63}\.qie$/;

const same = (left: string, right: string) => left.toLowerCase() === right.toLowerCase();

export function implementationFromSlot(word: Hex | undefined): Address | null {
  if (word === undefined || word.length !== 66) return null;
  const implementation = getAddress(`0x${word.slice(-40)}`);
  return implementation === zeroAddress ? null : implementation;
}

export function normalizeQieName(input: string): string | null {
  const name = input.trim().toLowerCase();
  return namePattern.test(name) ? name : null;
}

async function resolveInStore(reader: QieIdReader, store: (typeof qieIdStores)[number], name: string): Promise<Address | null> {
  const implementation = await reader.implementation(store.address);
  if (implementation === null || !same(implementation, store.implementation)) return null;
  const record = await reader.currency(store.address, name);
  if (record !== null && !same(record, zeroAddress)) return record;
  const evm = await reader.metadata(store.address, name);
  return evm !== null && isAddress(evm) && !same(evm, zeroAddress) ? evm : null;
}

export async function resolveQieName(reader: QieIdReader, input: string): Promise<Address | null> {
  const name = normalizeQieName(input);
  if (name === null) return null;
  for (const store of qieIdStores) {
    const resolved = await resolveInStore(reader, store, name);
    if (resolved !== null) return resolved;
  }
  return null;
}

export async function reverseQieName(reader: QieIdReader, address: Address): Promise<string | null> {
  const candidates = [await reader.defaultName(address), await reader.walletDomain(address)];
  for (const candidate of candidates) {
    const name = candidate === null ? null : normalizeQieName(candidate);
    if (name === null) continue;
    const forward = await resolveQieName(reader, name);
    if (forward !== null && same(forward, address)) return name;
  }
  return null;
}

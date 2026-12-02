import {
  eip1967ImplementationSlot,
  implementationFromSlot,
  qieIdDefaultName,
  qieIdDefaultNameAbi,
  qieIdRecordStoreAbi,
  qieIdWalletRegistry,
  qieIdWalletRegistryAbi,
  type QieIdReader,
} from "@secondline/protocol";
import { BaseError, ContractFunctionRevertedError, type PublicClient } from "viem";

export const qieNameNotice = "QIE ID name. A readable name, not a verified identity.";

export async function revertAsMissing<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof BaseError && error.walk((cause) => cause instanceof ContractFunctionRevertedError) !== null) return null;
    throw error;
  }
}

export function qieIdReader(client: PublicClient): QieIdReader {
  return {
    implementation: async (store) => implementationFromSlot(await client.getStorageAt({ address: store, slot: eip1967ImplementationSlot })),
    currency: (store, name) => revertAsMissing(() => client.readContract({ address: store, abi: qieIdRecordStoreAbi, functionName: "resolveCurrency", args: [name, "qie"] })),
    metadata: (store, name) => revertAsMissing(() => client.readContract({ address: store, abi: qieIdRecordStoreAbi, functionName: "resolveMetadata", args: [name, "evm"] })),
    defaultName: (owner) => revertAsMissing(() => client.readContract({ address: qieIdDefaultName, abi: qieIdDefaultNameAbi, functionName: "resolve", args: [owner] })),
    walletDomain: (owner) => revertAsMissing(() => client.readContract({ address: qieIdWalletRegistry, abi: qieIdWalletRegistryAbi, functionName: "userDomain", args: [owner] })),
  };
}

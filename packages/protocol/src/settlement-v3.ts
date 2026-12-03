import { recoverTypedDataAddress, type Address, type Hex } from "viem";
import { z } from "zod";

import { escrowDomainV3, mutualSettlementV3Types, type SettlementV3 } from "./typed-data-v3";

const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/).transform((value) => value as Address);
const uint = z.string().regex(/^\d+$/).transform((value) => BigInt(value));

export const signedSettlementV3Schema = z.object({
  schema: z.literal("secondline.settlement/2"),
  chainId: z.number().int().positive(),
  contract: address,
  settlement: z.object({
    orderId: uint,
    milestoneId: z.number().int().min(0).max(15),
    version: uint,
    asset: address,
    providerAmount: uint,
    resolutionHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/).transform((value) => value as Hex),
    expiry: uint,
  }),
  signature: z.string().regex(/^0x[0-9a-fA-F]+$/).transform((value) => value as Hex),
});

export type SignedSettlementV3 = z.infer<typeof signedSettlementV3Schema>;

export function settlementV3TypedData(chainId: number, contract: Address, settlement: SettlementV3) {
  return { domain: escrowDomainV3(chainId, contract), types: mutualSettlementV3Types, primaryType: "MutualSettlement" as const, message: settlement };
}

export function parseSignedSettlementV3(text: string): SignedSettlementV3 {
  return signedSettlementV3Schema.parse(JSON.parse(text));
}

export function serializeSettlementV3(chainId: number, contract: Address, settlement: SettlementV3, signature: Hex) {
  return {
    schema: "secondline.settlement/2" as const,
    chainId,
    contract,
    settlement: { ...settlement, orderId: settlement.orderId.toString(), version: settlement.version.toString(), providerAmount: settlement.providerAmount.toString(), expiry: settlement.expiry.toString() },
    signature,
  };
}

export function settlementV3Signer(signed: SignedSettlementV3): Promise<Address> {
  return recoverTypedDataAddress({ ...settlementV3TypedData(signed.chainId, signed.contract, signed.settlement), signature: signed.signature });
}

import { recoverTypedDataAddress, type Address, type Hex } from "viem";
import { z } from "zod";

import { escrowDomain, mutualSettlementTypes } from "./typed-data";

export type Settlement = {
  readonly orderId: bigint;
  readonly milestoneId: number;
  readonly revision: bigint;
  readonly asset: Address;
  readonly providerAmount: bigint;
  readonly resolutionHash: Hex;
  readonly expiry: bigint;
};

const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/).transform((value) => value as Address);
const uint = z.string().regex(/^\d+$/).transform((value) => BigInt(value));

export const signedSettlementSchema = z.object({
  schema: z.literal("secondline.settlement/1"),
  chainId: z.number().int().positive(),
  contract: address,
  settlement: z.object({
    orderId: uint,
    milestoneId: z.number().int().min(0).max(15),
    revision: uint,
    asset: address,
    providerAmount: uint,
    resolutionHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/).transform((value) => value as Hex),
    expiry: uint,
  }),
  providerSig: z.string().regex(/^0x[0-9a-fA-F]+$/).transform((value) => value as Hex),
});

export type SignedSettlement = z.infer<typeof signedSettlementSchema>;

export function settlementTypedData(chainId: number, contract: Address, settlement: Settlement) {
  return { domain: escrowDomain(chainId, contract), types: mutualSettlementTypes, primaryType: "MutualSettlement" as const, message: settlement };
}

export function parseSignedSettlement(text: string): SignedSettlement {
  return signedSettlementSchema.parse(JSON.parse(text));
}

export function serializeSettlement(chainId: number, contract: Address, settlement: Settlement, providerSig: Hex) {
  return {
    schema: "secondline.settlement/1" as const,
    chainId,
    contract,
    settlement: { ...settlement, orderId: settlement.orderId.toString(), revision: settlement.revision.toString(), providerAmount: settlement.providerAmount.toString(), expiry: settlement.expiry.toString() },
    providerSig,
  };
}

export function settlementSigner(signed: SignedSettlement): Promise<Address> {
  return recoverTypedDataAddress({ ...settlementTypedData(signed.chainId, signed.contract, signed.settlement), signature: signed.providerSig });
}

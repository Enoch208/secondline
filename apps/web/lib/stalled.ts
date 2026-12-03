import { signedSettlementV3Schema, type SignedSettlementV3 } from "@secondline/protocol";
import type { Address } from "viem";
import { z } from "zod";

import type { MilestoneView, OrderView } from "./order-model";

export type StalledOutcome = { readonly provider: bigint; readonly customer: bigint };

export type SettlementSigner = { readonly pending: boolean; readonly signer: Address | null };

export type SettlementContext = { readonly order: OrderView; readonly milestone: MilestoneView; readonly chainId: number; readonly contract: Address; readonly now: bigint | null };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const schemaTag = z.object({ schema: z.string() });

export function stalledOutcome(amount: bigint): StalledOutcome {
  const provider = amount / 2n;
  return { provider, customer: amount - provider };
}

export function counterpartyOf(order: OrderView, milestone: MilestoneView, account: Address): Address | null {
  if (same(account, order.customer)) return milestone.assignee;
  if (same(account, milestone.assignee)) return order.customer;
  return null;
}

export function settlementDomainProblem(signed: SignedSettlementV3, chainId: number, contract: Address): string | null {
  return signed.chainId === chainId && same(signed.contract, contract) ? null : "This settlement was signed for a different chain or contract.";
}

export function settlementProblem(signed: SignedSettlementV3, order: OrderView, milestone: MilestoneView, signer: Address, account: Address, now: bigint): string | null {
  const s = signed.settlement;
  const counterparty = counterpartyOf(order, milestone, account);
  if (counterparty === null) return "Only the customer or the current provider on this milestone can settle it.";
  if (s.orderId !== order.id || s.milestoneId !== milestone.id) return "This settlement is for another order or milestone.";
  if (!same(signer, counterparty)) return "This settlement was not signed by the other party on this milestone.";
  if (milestone.status !== "Disputed") return "This milestone is no longer disputed.";
  if (s.version !== milestone.version) return "The milestone changed since this settlement was signed. Ask for a fresh one.";
  if (!same(s.asset, order.asset)) return "This settlement names a different asset than this order.";
  if (s.providerAmount > milestone.amount) return "This settlement pays the provider more than the milestone holds.";
  if (s.expiry <= now) return "This settlement has expired. Ask for a fresh one.";
  return null;
}

export function importProblem(signed: SignedSettlementV3, recovered: SettlementSigner, context: SettlementContext, account: Address): string | null {
  const domain = settlementDomainProblem(signed, context.chainId, context.contract);
  if (domain !== null) return domain;
  if (recovered.pending || context.now === null) return null;
  if (recovered.signer === null) return "This settlement's signature cannot be read.";
  return settlementProblem(signed, context.order, context.milestone, recovered.signer, account, context.now);
}

function readJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (failure) {
    throw new Error("This file is not a SECONDLINE settlement.", { cause: failure });
  }
}

export function parseSettlementV3File(text: string): SignedSettlementV3 {
  const value = readJson(text);
  const tag = schemaTag.safeParse(value);
  if (tag.success && tag.data.schema === "secondline.settlement/1") throw new Error("This settlement was made for a SECONDLINE v2 order. Ask for one signed on this v3 order.");
  const parsed = signedSettlementV3Schema.safeParse(value);
  if (!parsed.success) throw new Error("This file is not a SECONDLINE settlement.", { cause: parsed.error });
  return parsed.data;
}

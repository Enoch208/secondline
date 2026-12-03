import { milestoneStatusOf, orderStatusOf, type MilestoneStatus, type OrderStatus } from "@secondline/protocol";
import type { Address, Hex } from "viem";
import { z } from "zod";

import type { EscrowVersion } from "./deployment";

export type OrderView = {
  readonly id: bigint;
  readonly customer: Address;
  readonly originalProvider: Address;
  readonly resolver: Address;
  readonly asset: Address;
  readonly funded: bigint;
  readonly remaining: bigint;
  readonly providerAllocated: bigint;
  readonly customerRefundAllocated: bigint;
  readonly acceptBy: bigint;
  readonly revision: bigint;
  readonly milestoneCount: number;
  readonly terminalCount: number;
  readonly termsHash: Hex;
  readonly status: OrderStatus;
};

export type MilestoneView = {
  readonly id: number;
  readonly assignee: Address;
  readonly amount: bigint;
  readonly dueAt: bigint;
  readonly submittedAt: bigint;
  readonly version: bigint | null;
  readonly disputedAt: bigint | null;
  readonly scopeHash: Hex;
  readonly evidenceHash: Hex;
  readonly status: MilestoneStatus;
};

type RawOrder = Omit<OrderView, "id" | "status"> & { readonly status: number };

export function toOrderView(id: bigint, raw: RawOrder): OrderView {
  return { ...raw, id, status: orderStatusOf(raw.status) };
}

const address = z.custom<Address>((value) => typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value));
const hash = z.custom<Hex>((value) => typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value));

const v2MilestoneSchema = z.object({
  assignee: address,
  amount: z.bigint(),
  dueAt: z.bigint(),
  submittedAt: z.bigint(),
  scopeHash: hash,
  evidenceHash: hash,
  status: z.number().int(),
});

const v3MilestoneSchema = v2MilestoneSchema.extend({ version: z.bigint(), disputedAt: z.bigint() });

export function toMilestoneView(id: number, raw: unknown, escrowVersion: EscrowVersion): MilestoneView {
  if (escrowVersion === "v3") {
    const parsed = v3MilestoneSchema.parse(raw);
    return { ...parsed, id, status: milestoneStatusOf(parsed.status) };
  }
  const parsed = v2MilestoneSchema.parse(raw);
  return { ...parsed, id, version: null, disputedAt: null, status: milestoneStatusOf(parsed.status) };
}

export type Role = "customer" | "provider" | "resolver" | "viewer";

export function roleOf(order: OrderView, milestones: readonly MilestoneView[], account: Address | undefined): Role {
  if (account === undefined) return "viewer";
  const lower = account.toLowerCase();
  if (order.customer.toLowerCase() === lower) return "customer";
  if (order.resolver.toLowerCase() === lower) return "resolver";
  const assigned = milestones.some((milestone) => milestone.assignee.toLowerCase() === lower);
  if (assigned || order.originalProvider.toLowerCase() === lower) return "provider";
  return "viewer";
}

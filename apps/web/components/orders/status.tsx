import { formatAmount, type MilestoneStatus, type OrderStatus } from "@secondline/protocol";
import type { Address } from "viem";
import { assetInfo } from "@/lib/escrow";
import { Chip, StatusText, type ChipTone } from "@/components/orv";

const orderTones: Record<OrderStatus, ChipTone> = {
  PendingAcceptance: "warning",
  Active: "info",
  Closed: "success",
  Cancelled: "neutral",
};

const orderLabels: Record<OrderStatus, string> = {
  PendingAcceptance: "Pending acceptance",
  Active: "Active",
  Closed: "Closed",
  Cancelled: "Cancelled",
};

const milestoneTones: Record<MilestoneStatus, ChipTone> = {
  Open: "info",
  Submitted: "warning",
  Disputed: "danger",
  Settled: "success",
  Refunded: "neutral",
  SplitSettled: "success",
};

const milestoneLabels: Record<MilestoneStatus, string> = {
  Open: "Open",
  Submitted: "Submitted",
  Disputed: "Disputed",
  Settled: "Settled",
  Refunded: "Refunded",
  SplitSettled: "Split settled",
};

export function OrderChip({ status }: { readonly status: OrderStatus }) {
  return <Chip tone={orderTones[status]} dot>{orderLabels[status]}</Chip>;
}

export function OrderStatusText({ status }: { readonly status: OrderStatus }) {
  return <StatusText tone={orderTones[status]}>{orderLabels[status]}</StatusText>;
}

export function MilestoneChip({ status }: { readonly status: MilestoneStatus }) {
  return <StatusText tone={milestoneTones[status]}>{milestoneLabels[status]}</StatusText>;
}

export function amountText(value: bigint, asset: Address): string {
  const info = assetInfo(asset);
  return formatAmount(value, info.decimals, info.symbol);
}

export function Amount({ value, asset }: { readonly value: bigint; readonly asset: Address }) {
  return <span className="tnum">{amountText(value, asset)}</span>;
}

const utc = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export function timeText(seconds: bigint): string {
  return seconds === 0n ? "—" : `${utc.format(new Date(Number(seconds) * 1000))} UTC`;
}

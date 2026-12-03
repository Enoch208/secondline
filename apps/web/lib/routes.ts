import type { EscrowVersion } from "./deployment";

export type OrderRef = { readonly version: EscrowVersion; readonly id: bigint };

export function orderPath(version: EscrowVersion, id: bigint | string): string {
  return `/orders/${version}/${id}`;
}

export function handoffPath(version: EscrowVersion, id: bigint | string, milestone?: number): string {
  const base = `${orderPath(version, id)}/handoff`;
  return milestone === undefined ? base : `${base}?m=${milestone}`;
}

export function disputePath(version: EscrowVersion, id: bigint | string, milestone: number): string {
  return `${orderPath(version, id)}/dispute/${milestone}`;
}

export function mergeOrderRefs(v2: readonly bigint[], v3: readonly bigint[]): OrderRef[] {
  const descending = (left: bigint, right: bigint) => (left > right ? -1 : left < right ? 1 : 0);
  return [
    ...[...v3].sort(descending).map((id): OrderRef => ({ version: "v3", id })),
    ...[...v2].sort(descending).map((id): OrderRef => ({ version: "v2", id })),
  ];
}

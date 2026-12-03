import type { HandoffManifest } from "@secondline/protocol";
import type { Address } from "viem";

import type { EscrowVersion } from "./deployment";
import type { MilestoneView, OrderView } from "./order-model";

export type PackageTarget = { readonly version: EscrowVersion; readonly chainId: number; readonly contract: Address };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function listedMilestoneProblems(ids: readonly number[], milestones: readonly MilestoneView[]): string[] {
  const first = ids[0];
  const outgoing = first === undefined ? undefined : milestones[first]?.assignee;
  return ids.flatMap((id) => {
    const current = milestones[id];
    if (current === undefined) return [`M${id + 1} does not exist on this order.`];
    if (current.status !== "Open" || outgoing === undefined || !same(current.assignee, outgoing)) return [`M${id + 1} is no longer open and assigned to the outgoing provider.`];
    return [];
  });
}

export function packageProblems(manifest: HandoffManifest, order: OrderView, milestones: readonly MilestoneView[], target: PackageTarget): readonly string[] {
  if (manifest.chainId !== target.chainId || !same(manifest.contract, target.contract)) return ["This package is for another chain or contract."];
  if (manifest.orderId !== order.id.toString()) return ["This package is for another order."];
  if (target.version === "v2" && manifest.revision !== order.revision.toString()) return ["The order changed since this package was made. Ask the customer for a fresh one."];
  if (manifest.termsHash !== order.termsHash) return ["The package names different order terms."];
  return target.version === "v3" ? listedMilestoneProblems(manifest.milestoneIds, milestones) : [];
}

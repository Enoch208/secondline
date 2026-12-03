import {
  formatAmount,
  MAX_MILESTONES,
  parseAmount,
  randomSalt,
  scopeHash,
  sumAmounts,
  termsHash,
  type TermsPackage,
} from "@secondline/protocol";
import { isAddress, type Address, type Hex } from "viem";
import type { AssetInfo } from "@/lib/assets";
import { localInput, toUnixSeconds } from "@/lib/download";

export type MilestoneDraft = {
  readonly key: string;
  readonly title: string;
  readonly scope: string;
  readonly amount: string;
  readonly due: string;
  readonly salt: string;
};

export type AssetChoice = "native" | "token";

export type Draft = {
  readonly asset: AssetChoice;
  readonly provider: string;
  readonly resolver: string;
  readonly acceptBy: string;
  readonly notes: string;
  readonly salt: string;
  readonly milestones: readonly MilestoneDraft[];
};

export function newMilestone(offsetDays: number): MilestoneDraft {
  return { key: randomSalt(), title: "", scope: "", amount: "", due: localInput(offsetDays * 24), salt: randomSalt() };
}

export function initialDraft(): Draft {
  return { asset: "native", provider: "", resolver: "", acceptBy: localInput(48), notes: "", salt: randomSalt(), milestones: [newMilestone(7), newMilestone(14)] };
}

export type Errors = Readonly<Record<string, string>>;

export type CheckContext = {
  readonly customer: Address | undefined;
  readonly contract: Address | null;
  readonly chainId: number;
  readonly reviewSeconds: bigint | null;
  readonly graceSeconds: bigint | null;
  readonly fundingBlock: string | null;
  readonly asset: AssetInfo;
  readonly cap: bigint | null;
  readonly now: bigint;
};

export type OrderArgs = {
  readonly provider: Address;
  readonly resolver: Address;
  readonly asset: Address;
  readonly acceptBy: bigint;
  readonly termsHash: Hex;
  readonly milestones: readonly { readonly amount: bigint; readonly dueAt: bigint; readonly scopeHash: Hex }[];
};

export type Checked = {
  readonly errors: Errors;
  readonly total: bigint;
  readonly ready: { readonly args: OrderArgs; readonly terms: TermsPackage } | null;
};

function participantErrors(draft: Draft, customer: Address | undefined): Record<string, string> {
  const errors: Record<string, string> = {};
  const lower = (value: string) => value.toLowerCase();
  if (!isAddress(draft.provider)) errors.provider = "Enter the provider's 0x address.";
  else if (customer !== undefined && lower(draft.provider) === lower(customer)) errors.provider = "The provider must differ from your wallet.";
  if (!isAddress(draft.resolver)) errors.resolver = "Enter an independent resolver's 0x address.";
  else if (lower(draft.resolver) === lower(draft.provider)) errors.resolver = "The resolver must differ from the provider.";
  else if (customer !== undefined && lower(draft.resolver) === lower(customer)) errors.resolver = "The resolver must differ from your wallet.";
  return errors;
}

function amountError(input: string, amount: bigint | null, asset: AssetInfo): string | null {
  if (amount !== null && amount > 0n) return null;
  if (amount === null && /^\d+\.\d+$/.test(input.trim())) return `${asset.symbol} amounts use at most ${asset.decimals} decimal places.`;
  return "Enter an amount greater than zero.";
}

export function checkDraft(draft: Draft, context: CheckContext): Checked {
  const { asset } = context;
  const errors = participantErrors(draft, context.customer);
  if ((draft.asset === "native") !== asset.native) errors.asset = "The selected asset is not available on this escrow.";
  else if (context.fundingBlock !== null) errors.asset = context.fundingBlock;
  if (context.reviewSeconds === null || context.graceSeconds === null) errors.periods = "Reading the escrow's review and grace periods…";
  const acceptBy = toUnixSeconds(draft.acceptBy);
  if (acceptBy === null || acceptBy <= context.now) errors.acceptBy = "Pick an acceptance deadline in the future.";
  if (draft.milestones.length === 0 || draft.milestones.length > MAX_MILESTONES) errors.milestones = `Use 1 to ${MAX_MILESTONES} milestones.`;
  const milestones = draft.milestones.map((milestone, index) => {
    const amount = parseAmount(milestone.amount, asset.decimals);
    const amountProblem = amountError(milestone.amount, amount, asset);
    const dueAt = toUnixSeconds(milestone.due);
    if (milestone.title.trim() === "") errors[`m${index}.title`] = "Name this milestone.";
    if (milestone.scope.trim() === "") errors[`m${index}.scope`] = "Describe what must be delivered.";
    if (amountProblem !== null) errors[`m${index}.amount`] = amountProblem;
    if (dueAt === null || acceptBy === null || dueAt <= acceptBy) errors[`m${index}.due`] = "Due date must be after the acceptance deadline.";
    const scope = { title: milestone.title.trim(), scope: milestone.scope.trim(), salt: milestone.salt };
    return { amount: amount ?? 0n, dueAt: dueAt ?? 0n, scope };
  });
  const total = sumAmounts(milestones.map((milestone) => milestone.amount));
  if (context.cap !== null && total > context.cap) {
    errors.total = `The total is above this escrow's per-order cap of ${formatAmount(context.cap, asset.decimals, asset.symbol)}.`;
  }
  if (context.customer === undefined) errors.wallet = "Connect the customer wallet.";
  if (context.contract === null) errors.contract = "The escrow is not deployed yet.";
  if (Object.keys(errors).length > 0 || context.contract === null || context.customer === undefined || acceptBy === null || context.reviewSeconds === null || context.graceSeconds === null) {
    return { errors, total, ready: null };
  }
  const committed = milestones.map((milestone, id) => ({ ...milestone, id, scopeHash: scopeHash(milestone.scope) }));
  const terms: TermsPackage = {
    schema: "secondline.terms/1",
    chainId: context.chainId,
    contract: context.contract,
    customer: context.customer,
    provider: draft.provider,
    resolver: draft.resolver,
    asset: asset.address,
    reviewSeconds: context.reviewSeconds.toString(),
    graceSeconds: context.graceSeconds.toString(),
    acceptBy: acceptBy.toString(),
    milestones: committed.map((m) => ({ id: m.id, amount: m.amount.toString(), dueAt: m.dueAt.toString(), scopeHash: m.scopeHash, scope: m.scope })),
    notes: draft.notes.trim(),
    salt: draft.salt,
  };
  const args: OrderArgs = {
    provider: draft.provider as Address,
    resolver: draft.resolver as Address,
    asset: asset.address,
    acceptBy,
    termsHash: termsHash(terms),
    milestones: committed.map((m) => ({ amount: m.amount, dueAt: m.dueAt, scopeHash: m.scopeHash })),
  };
  return { errors, total, ready: { args, terms } };
}

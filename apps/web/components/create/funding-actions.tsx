"use client";

import { escrowCommonAbi, formatAmount, NATIVE_ASSET } from "@secondline/protocol";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { erc20Abi, parseEventLogs } from "viem";
import { simulateContract, writeContract } from "wagmi/actions";

import { OrvButton } from "@/components/orv";
import { TxStatus } from "@/components/ui/tx-status";
import type { AssetInfo } from "@/lib/assets";
import { checkedGas } from "@/lib/checked-gas";
import { downloadJson } from "@/lib/download";
import { sameAddress } from "@/lib/escrow";
import { escrowCalls } from "@/lib/escrow-calls";
import { useEscrowTarget } from "@/lib/escrow-context";
import { assertFundable } from "@/lib/funding-guard";
import { fundingPlan, largerAllowance } from "@/lib/funding";
import { orderPath } from "@/lib/routes";
import { useEscrowWrite, type TxPhase } from "@/lib/use-escrow-write";
import { useAllowance } from "@/lib/use-funding";

import type { Checked } from "./draft";

function LabelledStatus({ label, phase }: { readonly label: string | null; readonly phase: TxPhase }): ReactNode {
  if (label === null || phase.kind === "idle") return <TxStatus phase={phase} />;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="t-mono-eyebrow text-[11px] text-orv-ink-2">{label}</span>
      <TxStatus phase={phase} />
    </div>
  );
}

export function FundingActions({ checked, asset }: { readonly checked: Checked; readonly asset: AssetInfo }) {
  const target = useEscrowTarget();
  const approval = useEscrowWrite();
  const funding = useEscrowWrite();
  const allowance = useAllowance(asset);
  const [saved, setSaved] = useState(false);
  const [orderId, setOrderId] = useState<bigint | null>(null);
  const ready = checked.ready;
  const total = formatAmount(checked.total, asset.decimals, asset.symbol);
  const plan = fundingPlan({ native: asset.native, allowance: allowance.value, total: checked.total });
  const inFlight = approval.busy || funding.busy;
  const done = orderId !== null || funding.phase.kind === "confirmed";
  const prerequisite =
    funding.blocker ??
    (ready === null ? Object.values(checked.errors)[0] ?? "Complete the earlier steps." : saved ? null : "Download the terms package first. The provider needs it to accept.");
  const allowanceNote = allowance.failed ? `Your ${asset.symbol} allowance could not be read. Try again.` : `Checking your ${asset.symbol} allowance…`;
  const stepNote = plan === "reading" ? allowanceNote : plan === "approve" ? `Approve exactly ${total} for the escrow, then fund.` : null;
  const canApprove = prerequisite === null && approval.blocker === null && plan === "approve" && !inFlight && !done;
  const canFund = prerequisite === null && plan === "fund" && !inFlight && !done;
  const note = prerequisite ?? (plan === "approve" ? approval.blocker ?? stepNote : stepNote);

  async function approve() {
    if (ready === null || sameAddress(ready.args.asset, NATIVE_ASSET)) return;
    const token = ready.args.asset;
    const amount = checked.total;
    const receipt = await approval.run(async ({ config, target: escrow, account }) => {
      await assertFundable(config, escrow, asset);
      const { request } = await simulateContract(config, { address: token, abi: erc20Abi, chainId: escrow.chain.id, account, functionName: "approve", args: [escrow.address, amount] });
      const gas = await checkedGas(config, request);
      return () => writeContract(config, { ...request, gas });
    });
    await (receipt === null ? allowance.refetch() : allowance.settleAt(receipt.blockNumber));
  }

  async function fund() {
    if (ready === null) return;
    const native = sameAddress(ready.args.asset, NATIVE_ASSET);
    const receipt = await funding.run(async ({ config, target: escrow, account }) => {
      await assertFundable(config, escrow, asset);
      const value = native ? checked.total : undefined;
      const { request } = await simulateContract(config, { ...escrowCalls(escrow).common, account, functionName: "createOrder", args: [ready.args], value });
      const gas = await checkedGas(config, request);
      return () => writeContract(config, { ...request, gas });
    });
    const created = receipt === null ? undefined : parseEventLogs({ abi: escrowCommonAbi, logs: receipt.logs, eventName: "OrderCreated" })[0];
    if (created !== undefined) setOrderId(created.args.orderId);
    if (!native) await allowance.refetch();
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <OrvButton size="sm" variant="secondary" disabled={ready === null} onClick={() => { if (ready !== null) { downloadJson(`secondline-terms-${ready.args.termsHash.slice(2, 10)}.json`, ready.terms); setSaved(true); } }}>
          {saved ? "Terms package saved" : "Download terms package"}
        </OrvButton>
        {asset.native ? null : (
          <OrvButton size="sm" variant={plan === "approve" ? "primary" : "secondary"} disabled={!canApprove} pending={approval.busy} onClick={() => void approve()}>
            Approve {total}
          </OrvButton>
        )}
        <OrvButton size="sm" disabled={!canFund} pending={funding.busy} onClick={() => void fund()}>
          Fund {total}
        </OrvButton>
        {orderId === null || target === null ? null : (
          <OrvButton size="sm" variant="secondary" asChild>
            <Link href={orderPath(target.version, orderId)}>Open order #{orderId.toString()}</Link>
          </OrvButton>
        )}
      </div>
      {asset.native || target === null ? null : largerAllowance(allowance.value, checked.total) ? (
        <p className="t-micro text-orv-ink-2">
          Your existing allowance of {formatAmount(allowance.value ?? 0n, asset.decimals, asset.symbol)} already covers this order. The escrow only pulls the order total, {total}.
        </p>
      ) : (
        <p className="t-micro text-orv-ink-2">
          The approval lets escrow <span className="break-all font-mono">{target.address}</span> take exactly {total} from token <span className="break-all font-mono">{asset.address}</span> when you fund, and no more.
        </p>
      )}
      {note === null || done ? null : <p className="t-micro text-orv-ink-2">{note}</p>}
      {asset.native ? null : <LabelledStatus label="Approve" phase={approval.phase} />}
      <LabelledStatus label={asset.native ? null : "Fund"} phase={funding.phase} />
    </>
  );
}

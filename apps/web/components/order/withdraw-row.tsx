"use client";

import { escrowCommonAbi } from "@secondline/protocol";
import { useState } from "react";
import { isAddress, zeroAddress, type Address } from "viem";
import { useConnection, useReadContract } from "wagmi";
import { simulateContract, writeContract } from "wagmi/actions";

import { amountText } from "@/components/orders/status";
import { Card, OrvButton } from "@/components/orv";
import { TxStatus } from "@/components/ui/tx-status";
import { Field, TextInput } from "@/components/ui/field";
import { checkedGas } from "@/lib/checked-gas";
import { escrowCalls, v3Call } from "@/lib/escrow-calls";
import { useEscrowCalls } from "@/lib/escrow-context";
import { useAssetInfo } from "@/lib/use-asset-info";
import { useEscrowWrite } from "@/lib/use-escrow-write";
import { withdrawRecipientProblem } from "@/lib/withdraw";

export function WithdrawRow({ asset, version }: { readonly asset: Address; readonly version: string }) {
  const connection = useConnection();
  const info = useAssetInfo(asset);
  const write = useEscrowWrite();
  const calls = useEscrowCalls();
  const [sending, setSending] = useState(false);
  const [recipient, setRecipient] = useState("");
  const [checked, setChecked] = useState(false);
  const credit = useReadContract({
    address: calls?.common.address,
    abi: escrowCommonAbi,
    chainId: calls?.common.chainId,
    functionName: "claimable",
    args: [asset, connection.address ?? zeroAddress],
    query: { enabled: calls !== null && connection.address !== undefined },
    scopeKey: version,
  });
  if (connection.address === undefined || calls === null || credit.data === undefined || credit.data === 0n) return null;
  const account = connection.address;
  const problem = recipient.trim() === "" ? null : withdrawRecipientProblem(recipient, account, calls.common.address);
  const valid = recipient.trim() !== "" && problem === null;
  const finish = () => credit.refetch();
  const withdraw = () =>
    void write
      .run(async ({ config, target, account: sender }) => {
        const { request } = await simulateContract(config, { ...escrowCalls(target).common, account: sender, functionName: "withdraw", args: [asset] });
        const gas = await checkedGas(config, request);
        return () => writeContract(config, { ...request, gas });
      })
      .then(finish);
  const send = () => {
    const to = recipient.trim();
    if (!isAddress(to)) return;
    void write
      .run(async ({ config, target, account: sender }) => {
        const { request } = await simulateContract(config, { ...v3Call(escrowCalls(target).versioned), account: sender, functionName: "withdrawTo", args: [asset, to] });
        const gas = await checkedGas(config, request);
        return () => writeContract(config, { ...request, gas });
      })
      .then(finish);
  };
  return (
    <Card radius={12} className="flex flex-col gap-4 bg-orv-inverse p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="t-label opacity-90">Ready to withdraw</p>
          <p className="tnum mt-1 text-[24px] font-medium tracking-[-0.04em]">{amountText(credit.data, info)}</p>
          <p className="t-micro opacity-70">Across all your orders in this asset. Only your wallet can withdraw it.</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <OrvButton size="sm" pending={write.busy} onClick={withdraw}>Withdraw</OrvButton>
          {calls.versioned.version === "v3" && !sending ? (
            <OrvButton size="sm" variant="secondary" onClick={() => setSending(true)}>Send to another address</OrvButton>
          ) : null}
        </div>
      </div>
      {sending ? (
        <div className="flex flex-col gap-3 text-orv-ink">
          <Field label="Recipient address" error={problem ?? undefined}>
            <TextInput value={recipient} onChange={(event) => setRecipient(event.target.value)} spellCheck={false} autoComplete="off" invalid={problem !== null} placeholder="0x…" />
          </Field>
          {valid ? <p className="break-all font-mono text-[12px] text-white">{`${amountText(credit.data, info)} to ${recipient.trim()}`}</p> : null}
          <label className="flex items-center gap-2 text-[13px] text-white">
            <input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} />
            I checked every character of this address
          </label>
          <div>
            <OrvButton size="sm" pending={write.busy} disabled={!valid || !checked} onClick={send}>Send</OrvButton>
          </div>
        </div>
      ) : null}
      <TxStatus phase={write.phase} />
    </Card>
  );
}

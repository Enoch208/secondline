"use client";

import { commitment, parseAmount, randomSalt, serializeSettlementV3, settlementV3TypedData, type SignedSettlementV3 } from "@secondline/protocol";
import { useState } from "react";
import type { Address } from "viem";
import { useConnection, useSignTypedData } from "wagmi";
import { simulateContract, writeContract } from "wagmi/actions";

import { JsonImport } from "@/components/handoff/json-import";
import { Banner } from "@/components/orders/notice";
import { amountText, timeText } from "@/components/orders/status";
import { Card, OrvButton } from "@/components/orv";
import { Field, TextArea, TextInput } from "@/components/ui/field";
import { TxStatus } from "@/components/ui/tx-status";
import { checkedGas } from "@/lib/checked-gas";
import { downloadJson } from "@/lib/download";
import { escrowCalls, v3Call } from "@/lib/escrow-calls";
import { counterpartyOf, importProblem, parseSettlementV3File, type SettlementContext } from "@/lib/stalled";
import { useAssetInfo } from "@/lib/use-asset-info";
import { useEscrowWrite, useWriteBlocker } from "@/lib/use-escrow-write";
import { useSettlementSigner } from "@/lib/use-settlement-signer";

import { AddressRows } from "./address-row";

type Shared = SettlementContext;

const validitySeconds = 86_400n;

function SignV3({ order, milestone, contract, chainId, now, counterparty, role }: Shared & { readonly counterparty: Address; readonly role: "customer" | "provider" }) {
  const sign = useSignTypedData();
  const blocker = useWriteBlocker();
  const info = useAssetInfo(order.asset);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [salt] = useState(randomSalt);
  const providerAmount = parseAmount(amount, info.decimals);
  const version = milestone.version;
  const valid = providerAmount !== null && providerAmount <= milestone.amount && note.trim() !== "" && version !== null && now !== null && blocker === null;
  function signIt() {
    if (providerAmount === null || version === null || now === null) return;
    const resolution = { schema: "secondline.resolution/1", orderId: order.id.toString(), milestoneId: milestone.id, providerAmount: providerAmount.toString(), note: note.trim(), salt };
    const settlement = { orderId: order.id, milestoneId: milestone.id, version, asset: order.asset, providerAmount, resolutionHash: commitment(resolution), expiry: now + validitySeconds };
    sign.mutate(settlementV3TypedData(chainId, contract, settlement), {
      onSuccess: (signature) => {
        downloadJson(`secondline-settlement-${order.id}-m${milestone.id + 1}.json`, serializeSettlementV3(chainId, contract, settlement, signature));
        downloadJson(`secondline-resolution-${order.id}-m${milestone.id + 1}.json`, resolution);
      },
    });
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] font-medium">{`Sign a split for the ${role}`}</p>
      <AddressRows rows={[{ label: role === "customer" ? "Customer" : "Provider", address: counterparty }]} />
      <Field label={`Provider receives (max ${amountText(milestone.amount, info)})`} hint="The rest returns to the customer. The signed file is valid for 24 hours or until this milestone changes.">
        <TextInput value={amount} inputMode="decimal" onChange={(e) => setAmount(e.target.value)} className="tnum font-mono" />
      </Field>
      {providerAmount !== null && providerAmount <= milestone.amount ? (
        <p className="text-[13px]">{`Provider receives ${amountText(providerAmount, info)}, customer receives ${amountText(milestone.amount - providerAmount, info)}.`}</p>
      ) : null}
      <Field label="What you agreed"><TextArea value={note} onChange={(e) => setNote(e.target.value)} maxLength={4000} /></Field>
      {sign.error !== null ? <Banner tone="danger">{sign.error.message.split("\n")[0] ?? "Signing failed."}</Banner> : null}
      <div className="flex flex-col items-start gap-2">
        <OrvButton size="sm" disabled={!valid} pending={sign.isPending} onClick={signIt}>{`Sign settlement for the ${role}`}</OrvButton>
        {blocker !== null ? <span className="t-micro text-orv-ink-2">{blocker}</span> : null}
      </div>
    </div>
  );
}

function ExecuteV3({ account, onDone, ...shared }: Shared & { readonly account: Address; readonly onDone: () => void }) {
  const { order, milestone } = shared;
  const info = useAssetInfo(order.asset);
  const write = useEscrowWrite();
  const [signed, setSigned] = useState<SignedSettlementV3 | null>(null);
  const recovered = useSettlementSigner(signed);
  const problem = signed === null ? null : importProblem(signed, recovered, shared, account);
  const checked = signed !== null && problem === null && !recovered.pending && recovered.signer !== null && shared.now !== null;
  async function execute() {
    if (signed === null || !checked) return;
    const receipt = await write.run(async ({ config, target, account: sender }) => {
      const { request } = await simulateContract(config, { ...v3Call(escrowCalls(target).versioned), account: sender, functionName: "resolveMutually", args: [signed.settlement, signed.signature] });
      const gas = await checkedGas(config, request);
      return () => writeContract(config, { ...request, gas });
    });
    if (receipt !== null) onDone();
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] font-medium">Execute a split the other party signed</p>
      <JsonImport label="Signed settlement from the other party" hint="Checked in your browser before sending." parse={parseSettlementV3File} onChange={setSigned} />
      {problem !== null ? <Banner tone="danger">{problem}</Banner> : null}
      {signed !== null && checked && recovered.signer !== null ? (
        <>
          <AddressRows rows={[{ label: "Signed by", address: recovered.signer }]} />
          <p className="text-[13px]">{`Provider receives ${amountText(signed.settlement.providerAmount, info)}, customer receives ${amountText(milestone.amount - signed.settlement.providerAmount, info)}. Valid until ${timeText(signed.settlement.expiry)}.`}</p>
        </>
      ) : null}
      <div className="flex flex-col items-start gap-2">
        <OrvButton size="sm" disabled={!checked || write.blocker !== null} pending={write.busy} onClick={() => void execute()}>Settle mutually</OrvButton>
        {write.blocker !== null ? <span className="t-micro text-orv-ink-2">{write.blocker}</span> : null}
        <TxStatus phase={write.phase} />
      </div>
    </div>
  );
}

export function MutualV3({ onDone, ...shared }: Shared & { readonly onDone: () => void }) {
  const account = useConnection().address;
  const counterparty = account === undefined ? null : counterpartyOf(shared.order, shared.milestone, account);
  const role = counterparty !== null && counterparty.toLowerCase() === shared.order.customer.toLowerCase() ? "customer" : "provider";
  return (
    <Card radius={12} className="flex flex-col gap-5 p-5">
      <p className="t-label">Settle without the resolver</p>
      <p className="t-micro text-orv-ink-2">Either party signs a split and sends the file privately. The other party checks it here and executes it. Use this if you agree before the resolver rules.</p>
      {account === undefined || counterparty === null ? (
        <p className="text-[13px] text-orv-ink-2">Connect the customer or provider wallet.</p>
      ) : (
        <>
          <SignV3 {...shared} counterparty={counterparty} role={role} />
          <ExecuteV3 {...shared} account={account} onDone={onDone} />
        </>
      )}
    </Card>
  );
}

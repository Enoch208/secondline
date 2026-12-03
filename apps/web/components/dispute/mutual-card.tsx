"use client";

import { commitment, parseAmount, parseSignedSettlement, randomSalt, serializeSettlement, settlementSigner, settlementTypedData, type SignedSettlement } from "@secondline/protocol";
import { useEffect, useState } from "react";
import type { Address } from "viem";
import { useConnection, useSignTypedData } from "wagmi";
import { simulateContract, writeContract } from "wagmi/actions";

import { JsonImport } from "@/components/handoff/json-import";
import { Banner } from "@/components/orders/notice";
import { amountText } from "@/components/orders/status";
import { Card, OrvButton } from "@/components/orv";
import { Field, TextArea, TextInput } from "@/components/ui/field";
import { TxStatus } from "@/components/ui/tx-status";
import { checkedGas } from "@/lib/checked-gas";
import { downloadJson } from "@/lib/download";
import { escrowCalls, v2Call } from "@/lib/escrow-calls";
import type { MilestoneView, OrderView } from "@/lib/order-model";
import { useAssetInfo } from "@/lib/use-asset-info";
import { useEscrowWrite } from "@/lib/use-escrow-write";

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function ProviderSign({ order, milestone, contract, chainId }: { readonly order: OrderView; readonly milestone: MilestoneView; readonly contract: Address; readonly chainId: number }) {
  const sign = useSignTypedData();
  const info = useAssetInfo(order.asset);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [salt] = useState(randomSalt);
  const providerAmount = parseAmount(amount, info.decimals);
  const valid = providerAmount !== null && providerAmount <= milestone.amount && note.trim() !== "";
  async function signIt() {
    if (providerAmount === null) return;
    const resolution = { schema: "secondline.resolution/1", orderId: order.id.toString(), milestoneId: milestone.id, providerAmount: providerAmount.toString(), note: note.trim(), salt };
    const settlement = { orderId: order.id, milestoneId: milestone.id, revision: order.revision, asset: order.asset, providerAmount, resolutionHash: commitment(resolution), expiry: BigInt(Math.floor(Date.now() / 1000)) + 86_400n };
    const signature = await sign.mutateAsync(settlementTypedData(chainId, contract, settlement));
    downloadJson(`secondline-settlement-${order.id}-m${milestone.id + 1}.json`, serializeSettlement(chainId, contract, settlement, signature));
    downloadJson(`secondline-resolution-${order.id}-m${milestone.id + 1}.json`, resolution);
  }
  return (
    <div className="flex flex-col gap-3">
      <Field label={`Amount you accept (max ${amountText(milestone.amount, info)})`}><TextInput value={amount} inputMode="decimal" onChange={(e) => setAmount(e.target.value)} className="tnum font-mono" /></Field>
      <Field label="What you agreed"><TextArea value={note} onChange={(e) => setNote(e.target.value)} maxLength={4000} /></Field>
      <OrvButton size="sm" className="self-start" disabled={!valid} pending={sign.isPending} onClick={() => void signIt()}>Sign settlement for the customer</OrvButton>
    </div>
  );
}

function CustomerExecute({ order, milestone, onDone }: { readonly order: OrderView; readonly milestone: MilestoneView; readonly onDone: () => void }) {
  const info = useAssetInfo(order.asset);
  const write = useEscrowWrite();
  const [signed, setSigned] = useState<SignedSettlement | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (signed === null) return;
    void settlementSigner(signed).then((signer) => {
      const s = signed.settlement;
      if (!same(signer, milestone.assignee)) setProblem("This settlement was not signed by the provider on this milestone.");
      else if (s.orderId !== order.id || s.milestoneId !== milestone.id || s.revision !== order.revision) setProblem("This settlement is for another milestone or an older revision.");
      else setProblem(null);
    });
  }, [signed, order.id, order.revision, milestone.id, milestone.assignee]);
  async function execute() {
    if (signed === null) return;
    const receipt = await write.run(async ({ config, target, account }) => {
      const { request } = await simulateContract(config, { ...v2Call(escrowCalls(target).versioned), account, functionName: "resolveMutually", args: [signed.settlement, signed.providerSig] });
      const gas = await checkedGas(config, request);
      return () => writeContract(config, { ...request, gas });
    });
    if (receipt !== null) onDone();
  }
  return (
    <div className="flex flex-col gap-3">
      <JsonImport label="Signed settlement from the provider" hint="Checked in your browser before sending." parse={parseSignedSettlement} onChange={setSigned} />
      {signed !== null && problem !== null ? <Banner tone="danger">{problem}</Banner> : null}
      {signed !== null && problem === null ? (
        <p className="text-[13px]">Provider receives {amountText(signed.settlement.providerAmount, info)}, you receive {amountText(milestone.amount - signed.settlement.providerAmount, info)}.</p>
      ) : null}
      <OrvButton size="sm" className="self-start" disabled={signed === null || problem !== null || write.blocker !== null} pending={write.busy} onClick={() => void execute()}>Settle mutually</OrvButton>
      <TxStatus phase={write.phase} />
    </div>
  );
}

export function MutualCard({ order, milestone, contract, chainId, onDone }: { readonly order: OrderView; readonly milestone: MilestoneView; readonly contract: Address; readonly chainId: number; readonly onDone: () => void }) {
  const connection = useConnection();
  const account = connection.address;
  const isProvider = account !== undefined && same(account, milestone.assignee);
  const isCustomer = account !== undefined && same(account, order.customer);
  return (
    <Card radius={12} className="flex flex-col gap-4 p-5">
      <p className="t-label">Settle without the resolver</p>
      <p className="t-micro text-orv-ink-2">The provider signs a split, the customer executes it. Use this if the resolver is unreachable.</p>
      {isProvider ? <ProviderSign order={order} milestone={milestone} contract={contract} chainId={chainId} /> : null}
      {isCustomer ? <CustomerExecute order={order} milestone={milestone} onDone={onDone} /> : null}
      {!isProvider && !isCustomer ? <p className="text-[13px] text-orv-ink-2">Connect the customer or provider wallet.</p> : null}
    </Card>
  );
}

"use client";

import { manifestHash, milestoneLabel, parseAmount, parseManifest, type HandoffManifest } from "@secondline/protocol";
import { formatUnits, type Address } from "viem";
import { useState } from "react";
import { useConnection, useSignTypedData } from "wagmi";

import { Banner } from "@/components/orders/notice";
import { Card, OrvButton } from "@/components/orv";
import { Field, TextInput } from "@/components/ui/field";
import { serializeAnyQuote, signMigration } from "@/lib/any-quote";
import type { EscrowVersion } from "@/lib/deployment";
import { downloadJson, localInput, toUnixSeconds } from "@/lib/download";
import type { MilestoneView, OrderView } from "@/lib/order-model";
import { packageProblems } from "@/lib/package-check";
import { draftProblem, quoteDraft, quoteHours, quoteHoursError, type DraftItem } from "@/lib/quote-draft";
import { useAssetInfo } from "@/lib/use-asset-info";
import { useWriteBlocker } from "@/lib/use-escrow-write";

import { JsonImport } from "./json-import";

type Terms = Readonly<Record<number, { readonly amount: string; readonly due: string }>>;

export function QuoteTab({ order, milestones, contract, chainId, version }: {
  readonly order: OrderView; readonly milestones: readonly MilestoneView[]; readonly contract: Address; readonly chainId: number; readonly version: EscrowVersion;
}) {
  const connection = useConnection();
  const blocker = useWriteBlocker();
  const sign = useSignTypedData();
  const info = useAssetInfo(order.asset);
  const [manifest, setManifest] = useState<HandoffManifest | null>(null);
  const [terms, setTerms] = useState<Terms>({});
  const [expiryHours, setExpiryHours] = useState("24");
  const [acknowledged, setAcknowledged] = useState(false);
  const problems = manifest === null ? [] : packageProblems(manifest, order, milestones, { version, chainId, contract });
  const selected = manifest?.milestoneIds.map((id) => milestones[id]).filter((m): m is MilestoneView => m !== undefined) ?? [];
  const items: DraftItem[] = selected.flatMap((m) => {
    const entry = terms[m.id];
    const amount = parseAmount(entry?.amount ?? formatUnits(m.amount, info.decimals), info.decimals);
    const due = toUnixSeconds(entry?.due ?? localInput(24 * 7));
    return amount === null || due === null ? [] : [{ id: m.id, version: m.version, oldAmount: m.amount, oldDueAt: m.dueAt, newAmount: amount, newDueAt: due }];
  });
  const complete = selected.length > 0 && items.length === selected.length;
  const itemProblem = complete ? draftProblem(version, items) : null;
  const outgoing = selected[0]?.assignee;
  const hours = quoteHours(expiryHours);
  const ready = manifest !== null && problems.length === 0 && itemProblem === null && acknowledged && outgoing !== undefined && hours !== null && complete && connection.address !== undefined && blocker === null;

  async function signQuote() {
    if (!ready || manifest === null || outgoing === undefined || hours === null || connection.address === undefined) return;
    const expiry = BigInt(Math.floor(Date.now() / 1000)) + hours * 3600n;
    const draft = quoteDraft({ version, chainId, contract }, order, { outgoing, replacement: connection.address, handoffHash: manifestHash(manifest), expiry }, items);
    if (draft === null) return;
    const replacementSig = await signMigration(sign, draft);
    downloadJson(`secondline-quote-${order.id}-rev${order.revision}.json`, serializeAnyQuote(draft.sign(replacementSig)));
  }

  return (
    <Card radius={12} className="flex flex-col gap-5 p-5">
      <JsonImport label="Handoff package from the customer" hint="Verified in your browser against the live order." parse={parseManifest} onChange={(value) => { setManifest(value); setTerms({}); }} />
      {problems.map((problem) => <Banner key={problem} tone="danger">{problem}</Banner>)}
      {manifest !== null && problems.length === 0 ? (
        <>
          <div className="orv-sq orv-sq-12 bg-background p-4 text-[13px] leading-[1.5]">
            <p className="t-label">Outstanding scope</p>
            <p className="mt-1 whitespace-pre-wrap text-orv-ink-2">{manifest.outstandingScope}</p>
            <p className="mt-3 font-mono text-[12px] text-orv-ink-2">package digest {manifestHash(manifest).slice(0, 18)}…</p>
          </div>
          {selected.map((m) => (
            <div key={m.id} className="grid grid-cols-[56px_1fr_1fr] items-end gap-3 max-[809.98px]:grid-cols-1">
              <span className="pb-3 font-mono text-[13px]">{milestoneLabel(m.id)}</span>
              <Field label={`Your price (max ${formatUnits(m.amount, info.decimals)} ${info.symbol})`}>
                <TextInput className="tnum font-mono" value={terms[m.id]?.amount ?? formatUnits(m.amount, info.decimals)} onChange={(e) => setTerms({ ...terms, [m.id]: { amount: e.target.value, due: terms[m.id]?.due ?? localInput(24 * 7) } })} />
              </Field>
              <Field label="Your deadline">
                <TextInput type="datetime-local" value={terms[m.id]?.due ?? localInput(24 * 7)} onChange={(e) => setTerms({ ...terms, [m.id]: { amount: terms[m.id]?.amount ?? formatUnits(m.amount, info.decimals), due: e.target.value } })} />
              </Field>
            </div>
          ))}
          <Field label="Quote valid for (hours)" error={hours === null ? quoteHoursError : undefined} hint={version === "v3" ? "Signatures stay usable until they expire or one of these milestones changes." : "Signatures stay usable until they expire or the order revision changes."}>
            <TextInput value={expiryHours} inputMode="numeric" invalid={hours === null} onChange={(e) => setExpiryHours(e.target.value)} className="w-28" />
          </Field>
          <label className="flex items-start gap-3 text-[13px] leading-[1.5]">
            <input type="checkbox" className="mt-1" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
            I checked the scope, file access and rights statement. Signing commits me to this exact package digest.
          </label>
          {itemProblem !== null ? <Banner tone="danger">{itemProblem}</Banner> : null}
          <div className="flex flex-wrap items-center gap-2">
            <OrvButton size="sm" disabled={!ready} pending={sign.isPending} onClick={() => void signQuote()}>Sign quote</OrvButton>
            {blocker !== null ? <span className="t-micro text-orv-ink-2">{blocker}</span> : null}
            {sign.error !== null ? <span className="t-micro text-orv-danger">{sign.error.message.split("\n")[0]}</span> : null}
          </div>
        </>
      ) : null}
    </Card>
  );
}

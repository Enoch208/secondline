"use client";

import { manifestHash, milestoneLabel, randomSalt, type HandoffManifest } from "@secondline/protocol";
import { useState } from "react";
import type { Address } from "viem";

import { Card, OrvButton } from "@/components/orv";
import { Field, TextArea } from "@/components/ui/field";
import { downloadJson, sha256Hex } from "@/lib/download";
import type { MilestoneView, OrderView } from "@/lib/order-model";
import { useAssetInfo } from "@/lib/use-asset-info";

import { amountText } from "../orders/status";

const RIGHTS = "The customer grants the replacement provider the right to access, modify and complete the delivered work listed here for this order only.";

export function PackageTab({ order, milestones, contract, chainId, preselect }: {
  readonly order: OrderView;
  readonly milestones: readonly MilestoneView[];
  readonly contract: Address;
  readonly chainId: number;
  readonly preselect: number | null;
}) {
  const info = useAssetInfo(order.asset);
  const open = milestones.filter((m) => m.status === "Open");
  const [selected, setSelected] = useState<number[]>(preselect === null ? [] : [preselect]);
  const [summary, setSummary] = useState("");
  const [scope, setScope] = useState("");
  const [checklist, setChecklist] = useState("");
  const [rights, setRights] = useState(RIGHTS);
  const [files, setFiles] = useState<HandoffManifest["files"]>([]);
  const [salt] = useState(randomSalt);
  const outgoing = open.find((m) => selected.includes(m.id))?.assignee;
  const mixed = open.some((m) => selected.includes(m.id) && m.assignee !== outgoing);
  const manifest: HandoffManifest = {
    schema: "secondline.handoff/1", chainId, contract, orderId: order.id.toString(), revision: order.revision.toString(), termsHash: order.termsHash,
    milestoneIds: [...selected].sort((a, b) => a - b),
    acceptedEvidence: milestones.filter((m) => m.status === "Settled" || m.status === "SplitSettled").map((m) => ({ milestoneId: m.id, evidenceHash: m.evidenceHash })),
    workSummary: summary.trim(), outstandingScope: scope.trim(),
    accessChecklist: checklist.split("\n").map((line) => line.trim()).filter((line) => line !== ""),
    files, rightsStatement: rights.trim(), salt,
  };
  const ready = selected.length > 0 && !mixed && manifest.outstandingScope !== "" && manifest.rightsStatement !== "";
  return (
    <Card radius={12} className="flex flex-col gap-5 p-5">
      <div className="flex flex-col gap-2">
        <span className="t-label">Milestones to hand off</span>
        {open.length === 0 ? <p className="t-micro text-orv-ink-2">No open milestones. Submitted, disputed and settled work never moves.</p> : null}
        {open.map((m) => (
          <label key={m.id} className="flex items-center gap-3 text-[13px]">
            <input type="checkbox" checked={selected.includes(m.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, m.id] : selected.filter((id) => id !== m.id))} />
            <span className="font-mono">{milestoneLabel(m.id)}</span>
            <span>{amountText(m.amount, info)}</span>
            {m.version === null ? null : <span className="tnum font-mono text-[12px] text-orv-ink-2">version {m.version.toString()}</span>}
            <span className="font-mono text-[12px] text-orv-ink-2">{m.assignee.slice(0, 8)}…</span>
          </label>
        ))}
        {mixed ? <p role="alert" className="text-[13px] text-orv-danger">One quote moves work from one provider. Pick milestones with the same assignee.</p> : null}
      </div>
      <Field label="Work completed so far"><TextArea value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={4000} /></Field>
      <Field label="Outstanding scope" hint="What the replacement must finish. Scope commitments on chain stay unchanged."><TextArea value={scope} onChange={(e) => setScope(e.target.value)} maxLength={4000} /></Field>
      <Field label="Access checklist" hint="One item per line, e.g. repository read access. Never paste passwords or keys."><TextArea value={checklist} onChange={(e) => setChecklist(e.target.value)} /></Field>
      <Field label="Files to share privately" hint="Hashed with SHA-256 in your browser. Share the files themselves through your own storage.">
        <input type="file" multiple className="text-[13px]" onChange={(e) => void Promise.all([...(e.target.files ?? [])].map(async (f) => ({ label: f.name.slice(0, 120), sha256: await sha256Hex(f) }))).then(setFiles)} />
      </Field>
      <Field label="Rights statement"><TextArea value={rights} onChange={(e) => setRights(e.target.value)} maxLength={2000} /></Field>
      <div className="flex flex-wrap items-center gap-3">
        <OrvButton size="sm" disabled={!ready} onClick={() => downloadJson(`secondline-handoff-${order.id}-rev${order.revision}.json`, manifest)}>
          Download handoff package
        </OrvButton>
        {ready ? <span className="font-mono text-[12px] text-orv-ink-2">digest {manifestHash(manifest).slice(0, 18)}…</span> : null}
      </div>
      <p className="t-micro text-orv-ink-2">This file may contain confidential information. Send it to the replacement privately. The digest proves only that the bytes are unchanged, not that the work is complete or usable.</p>
    </Card>
  );
}

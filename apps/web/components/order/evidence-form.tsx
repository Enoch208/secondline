"use client";

import { evidenceHash, randomSalt, reasonHash, type EvidencePackage } from "@secondline/protocol";
import { useState } from "react";
import type { Hex } from "viem";

import { OrvButton } from "@/components/orv";
import { Field, TextArea } from "@/components/ui/field";
import { deployments } from "@/lib/deployment";
import { downloadJson, sha256Hex } from "@/lib/download";

export function EvidenceForm({ orderId, milestoneId, contract, onCommit, pending }: {
  readonly orderId: bigint;
  readonly milestoneId: number;
  readonly contract: string;
  readonly onCommit: (hash: Hex) => void;
  readonly pending: boolean;
}) {
  const [summary, setSummary] = useState("");
  const [files, setFiles] = useState<EvidencePackage["files"]>([]);
  const [salt] = useState(randomSalt);
  const evidence: EvidencePackage = { schema: "secondline.evidence/1", chainId: deployments.chain.id, contract, orderId: orderId.toString(), milestoneId, summary: summary.trim(), files, salt };
  const valid = evidence.summary.length > 0;
  return (
    <div className="flex flex-col gap-3 orv-sq orv-sq-12 bg-background p-4">
      <Field label="What you delivered" hint="Saved in a private evidence file for the customer. Only its hash goes on chain.">
        <TextArea value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={4000} />
      </Field>
      <Field label="Deliverable files" hint="Hashed in your browser with SHA-256. Files are never uploaded.">
        <input
          type="file"
          multiple
          className="text-[13px]"
          onChange={(e) => {
            const picked = [...(e.target.files ?? [])];
            void Promise.all(picked.map(async (file) => ({ label: file.name.slice(0, 200), sha256: await sha256Hex(file) }))).then(setFiles);
          }}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <OrvButton
          size="sm"
          disabled={!valid}
          pending={pending}
          onClick={() => {
            downloadJson(`secondline-evidence-${orderId}-m${milestoneId + 1}.json`, evidence);
            onCommit(evidenceHash(evidence));
          }}
        >
          Save evidence and submit
        </OrvButton>
      </div>
    </div>
  );
}

export function ReasonForm({ onCommit, pending }: { readonly onCommit: (hash: Hex) => void; readonly pending: boolean }) {
  const [text, setText] = useState("");
  const [salt] = useState(randomSalt);
  return (
    <div className="flex flex-col gap-3 orv-sq orv-sq-12 bg-background p-4">
      <Field label="Why you dispute this submission" hint="The reason file is saved for the resolver. Only its hash goes on chain. Disputed work can no longer be moved or refunded.">
        <TextArea value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} />
      </Field>
      <OrvButton
        size="sm"
        disabled={text.trim() === ""}
        pending={pending}
        onClick={() => {
          const reason = { schema: "secondline.reason/1" as const, text: text.trim(), salt };
          downloadJson(`secondline-dispute-reason-${salt.slice(2, 10)}.json`, reason);
          onCommit(reasonHash(reason));
        }}
      >
        Save reason and open dispute
      </OrvButton>
    </div>
  );
}

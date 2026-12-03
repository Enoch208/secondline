import { explorerTx } from "@secondline/protocol";

import { Chip, type ChipTone } from "@/components/orv";
import { deployments } from "@/lib/deployment";
import type { TxPhase } from "@/lib/use-escrow-write";

const COPY: Record<TxPhase["kind"], { readonly tone: ChipTone; readonly label: string }> = {
  idle: { tone: "neutral", label: "" },
  simulating: { tone: "neutral", label: "Checking with the contract" },
  signing: { tone: "warning", label: "Confirm in your wallet" },
  pending: { tone: "warning", label: "Waiting for confirmation" },
  confirmed: { tone: "success", label: "Confirmed on chain" },
  reverted: { tone: "danger", label: "Reverted on chain" },
  cancelled: { tone: "danger", label: "Cancelled in your wallet" },
  unknown: { tone: "warning", label: "Outcome unknown" },
  failed: { tone: "danger", label: "Not sent" },
};

export function TxStatus({ phase }: { readonly phase: TxPhase }) {
  if (phase.kind === "idle") return null;
  const hash = "hash" in phase ? phase.hash : undefined;
  const url = hash === undefined ? undefined : explorerTx(deployments.chain, hash);
  return (
    <div className="flex flex-wrap items-center gap-2 t-micro" role="status" aria-live="polite">
      <Chip tone={COPY[phase.kind].tone} dot>{COPY[phase.kind].label}</Chip>
      {hash !== undefined && url !== undefined ? (
        <a href={url} target="_blank" rel="noreferrer" className="font-mono text-primary hover:underline hover:underline-offset-4">
          {hash.slice(0, 10)}…{hash.slice(-6)}
        </a>
      ) : hash !== undefined ? (
        <span className="font-mono text-orv-ink-2">{hash}</span>
      ) : null}
      {phase.kind === "failed" ? <span className="text-orv-danger">{phase.failure.message}</span> : null}
      {phase.kind === "unknown" ? <span className="text-orv-ink-2">{phase.message}</span> : null}
    </div>
  );
}

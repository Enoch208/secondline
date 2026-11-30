"use client";

import { escrowAbi, NATIVE_ASSET, PILOT_GRACE_SECONDS, PILOT_REVIEW_SECONDS } from "@secondline/protocol";
import { useMemo, useState } from "react";
import { useConnection, useReadContracts } from "wagmi";

import { Card, OrvButton } from "@/components/orv";
import { deployment } from "@/lib/deployment";
import { escrow } from "@/lib/escrow";

import { checkDraft, initialDraft, type Draft } from "./draft";
import { MilestonesStep } from "./milestones-step";
import { ParticipantsStep } from "./participants-step";
import { ReviewStep } from "./review-step";
import { Stepper } from "./stepper";

const STEP_FIELDS: readonly ((key: string) => boolean)[] = [
  (key) => ["provider", "resolver", "acceptBy"].includes(key),
  (key) => key.startsWith("m") || key === "total",
];

function useChainTerms() {
  const call = { address: escrow?.address, abi: escrowAbi, chainId: escrow?.chainId } as const;
  const reads = useReadContracts({
    contracts: [
      { ...call, functionName: "capOf", args: [NATIVE_ASSET] },
      { ...call, functionName: "reviewPeriod" },
      { ...call, functionName: "gracePeriod" },
    ],
    allowFailure: false,
    query: { enabled: escrow !== null },
  });
  const [cap, review, grace] = reads.data ?? [null, PILOT_REVIEW_SECONDS, PILOT_GRACE_SECONDS];
  return { cap, review: BigInt(review), grace: BigInt(grace) };
}

export function CreateOrder() {
  const connection = useConnection();
  const terms = useChainTerms();
  const [draft, setDraft] = useState<Draft>(initialDraft);
  const [step, setStep] = useState(0);
  const [touched, setTouched] = useState(0);
  const { decimals, symbol } = deployment.chain.nativeCurrency;
  const checked = useMemo(
    () =>
      checkDraft(draft, {
        customer: connection.address,
        contract: escrow?.address ?? null,
        chainId: deployment.chain.id,
        reviewSeconds: terms.review,
        graceSeconds: terms.grace,
        decimals,
        cap: terms.cap,
        now: BigInt(Math.floor(Date.now() / 1000)),
      }),
    [draft, connection.address, terms.review, terms.grace, terms.cap, decimals],
  );
  const visible = Object.fromEntries(Object.entries(checked.errors).filter(([key]) => step < touched || STEP_FIELDS.slice(0, touched).some((f) => f(key))));
  const stepClean = (index: number) => !Object.keys(checked.errors).some((key) => STEP_FIELDS[index]?.(key) ?? false);
  const onChange = (next: Partial<Draft>) => setDraft((current) => ({ ...current, ...next }));
  const next = () => {
    setTouched(Math.max(touched, step + 1));
    if (stepClean(step)) setStep(step + 1);
  };
  return (
    <div className="flex flex-col gap-4">
      <Stepper step={step} onStep={setStep} reachable={stepClean(0) ? (stepClean(1) ? 2 : 1) : 0} />
      {step === 2 ? (
        <ReviewStep checked={checked} symbol={symbol} decimals={decimals} reviewSeconds={terms.review} graceSeconds={terms.grace} />
      ) : (
        <Card radius={12} className="flex flex-col gap-5 p-5">
          {step === 0 ? (
            <ParticipantsStep draft={draft} errors={visible} customer={connection.address} onChange={onChange} />
          ) : (
            <MilestonesStep draft={draft} errors={visible} symbol={symbol} onChange={onChange} />
          )}
          <div className="flex items-center justify-end gap-2">
            {step > 0 ? <OrvButton size="sm" variant="secondary" onClick={() => setStep(step - 1)}>Back</OrvButton> : null}
            <OrvButton size="sm" onClick={next}>Continue</OrvButton>
          </div>
        </Card>
      )}
    </div>
  );
}

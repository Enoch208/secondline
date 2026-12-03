"use client";

import { escrowCommonAbi, escrowV3Abi, NATIVE_ASSET } from "@secondline/protocol";
import { useMemo, useState } from "react";
import type { Address } from "viem";
import { useConnection, useReadContract, useReadContracts } from "wagmi";

import { Banner } from "@/components/orders/notice";
import { Card, OrvButton } from "@/components/orv";
import { assetInfo } from "@/lib/assets";
import { deployments } from "@/lib/deployment";
import { firstLine } from "@/lib/shortfall";
import { useEscrowCalls, useEscrowTarget } from "@/lib/escrow-context";
import { useFundingBlocks, useTokenOption } from "@/lib/use-funding";

import { AssetPicker } from "./asset-picker";
import { checkDraft, initialDraft, type Draft } from "./draft";
import { MilestonesStep } from "./milestones-step";
import { ParticipantsStep } from "./participants-step";
import { ReviewStep } from "./review-step";
import { Stepper } from "./stepper";

const STEP_FIELDS: readonly ((key: string) => boolean)[] = [
  (key) => ["provider", "resolver", "acceptBy"].includes(key),
  (key) => key.startsWith("m") || key === "total" || key === "asset",
];

function useChainTerms(asset: Address) {
  const calls = useEscrowCalls();
  const call = { address: calls?.common.address, abi: escrowCommonAbi, chainId: calls?.common.chainId } as const;
  const periods = useReadContracts({
    contracts: [
      { ...call, functionName: "reviewPeriod" },
      { ...call, functionName: "gracePeriod" },
    ],
    allowFailure: false,
    query: { enabled: calls !== null },
  });
  const cap = useReadContract({ ...call, functionName: "capOf", args: [asset], query: { enabled: calls !== null } });
  const v3 = calls?.versioned.version === "v3" ? calls.versioned.call : undefined;
  const resolution = useReadContract({ address: v3?.address, abi: escrowV3Abi, chainId: v3?.chainId, functionName: "resolutionPeriod", query: { enabled: v3 !== undefined } });
  const resolutionRead = v3 === undefined || resolution.data !== undefined;
  const data = resolutionRead ? periods.data : undefined;
  return {
    contract: calls?.common.address ?? null,
    cap: cap.data ?? null,
    review: data === undefined ? null : BigInt(data[0]),
    grace: data === undefined ? null : BigInt(data[1]),
    resolution: resolution.data === undefined ? null : BigInt(resolution.data),
    error: periods.error ?? resolution.error,
  };
}

export function CreateOrder() {
  const connection = useConnection();
  const chain = useEscrowTarget()?.chain ?? deployments.chain;
  const option = useTokenOption();
  const [draft, setDraft] = useState<Draft>(initialDraft);
  const [step, setStep] = useState(0);
  const [touched, setTouched] = useState(0);
  const native = useMemo(() => assetInfo(chain, NATIVE_ASSET), [chain]);
  const asset = draft.asset === "token" && option.status === "ready" ? option.info : native;
  const terms = useChainTerms(asset.address);
  const blocks = useFundingBlocks(native, option);
  const checked = useMemo(
    () =>
      checkDraft(draft, {
        customer: connection.address,
        contract: terms.contract,
        chainId: chain.id,
        reviewSeconds: terms.review,
        graceSeconds: terms.grace,
        fundingBlock: draft.asset === "token" ? blocks.token : blocks.native,
        asset,
        cap: terms.cap,
        now: BigInt(Math.floor(Date.now() / 1000)),
      }),
    [draft, connection.address, terms.contract, chain.id, terms.review, terms.grace, blocks.native, blocks.token, draft.asset, asset, terms.cap],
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
      {terms.error === null ? null : <Banner tone="danger">{`Could not read the escrow's timing rules: ${firstLine(terms.error.message)}`}</Banner>}
      <Stepper step={step} onStep={setStep} reachable={stepClean(0) ? (stepClean(1) ? 2 : 1) : 0} />
      {step === 2 ? (
        <ReviewStep checked={checked} asset={asset} reviewSeconds={terms.review} graceSeconds={terms.grace} resolutionSeconds={terms.resolution} />
      ) : (
        <Card radius={12} className="flex flex-col gap-5 p-5">
          {step === 0 ? (
            <ParticipantsStep draft={draft} errors={visible} customer={connection.address} onChange={onChange} />
          ) : (
            <>
              <AssetPicker
                choice={draft.asset}
                option={option}
                selected={asset}
                native={native}
                cap={terms.cap}
                blocks={blocks}
                error={checked.errors.asset}
                onChoose={(choice) => onChange({ asset: choice })}
              />
              <MilestonesStep draft={draft} errors={visible} symbol={asset.symbol} onChange={onChange} />
            </>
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

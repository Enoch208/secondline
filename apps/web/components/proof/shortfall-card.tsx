"use client";

import { NATIVE_ASSET, escrowCommonAbi, escrowV3Abi } from "@secondline/protocol";
import { useBalance, useReadContracts } from "wagmi";

import { Card, Chip } from "@/components/orv";
import { amountText } from "@/components/orders/status";
import { assetInfo, tokenPinFor, type AssetInfo } from "@/lib/assets";
import { configuredTargets, deployments, type EscrowTarget } from "@/lib/deployment";
import { firstLine, shortfallFromBalances } from "@/lib/shortfall";

type Reading = { readonly info: AssetInfo; readonly value: bigint | undefined };

function ReadingRow({ reading, error }: { readonly reading: Reading; readonly error: string | null }) {
  const { info, value } = reading;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 text-[13px] first:border-t-0">
      <span className="text-orv-ink-2">{info.symbol}</span>
      {error !== null ? (
        <span className="text-orv-danger">{error}</span>
      ) : value === undefined ? (
        <span className="text-orv-ink-2">Reading…</span>
      ) : value === 0n ? (
        <Chip tone="success" dot>No shortfall</Chip>
      ) : (
        <Chip tone="warning" dot>Shortfall {amountText(value, info)}</Chip>
      )}
    </div>
  );
}

function Frame({ target, children }: { readonly target: EscrowTarget; readonly children: React.ReactNode }) {
  return (
    <Card radius={12} className="p-5">
      <p className="t-label pb-1">{target.version} shortfall check</p>
      <p className="t-micro pb-2 text-orv-ink-2">Live on-chain read: what the escrow owes in each asset minus what it holds.</p>
      {children}
    </Card>
  );
}

function V3Shortfall({ target }: { readonly target: EscrowTarget }) {
  const pin = tokenPinFor(target.chain);
  const assets = [assetInfo(target.chain, NATIVE_ASSET), ...(pin === null ? [] : [assetInfo(target.chain, pin.address)])];
  const reads = useReadContracts({
    contracts: assets.map((info) => ({ address: target.address, abi: escrowV3Abi, chainId: target.chain.id, functionName: "shortfall" as const, args: [info.address] as const })),
    allowFailure: true,
  });
  const failure = reads.error === null ? null : firstLine(reads.error.message);
  return (
    <Frame target={target}>
      {assets.map((info, index) => {
        const entry = reads.data?.[index];
        const error = failure ?? (entry?.status === "failure" ? firstLine(entry.error.message) : null);
        return <ReadingRow key={info.address} reading={{ info, value: entry?.status === "success" ? entry.result : undefined }} error={error} />;
      })}
    </Frame>
  );
}

function V2Shortfall({ target }: { readonly target: EscrowTarget }) {
  const info = assetInfo(target.chain, NATIVE_ASSET);
  const base = { address: target.address, abi: escrowCommonAbi, chainId: target.chain.id, args: [NATIVE_ASSET] as const };
  const reads = useReadContracts({
    contracts: [{ ...base, functionName: "escrowedByAsset" as const }, { ...base, functionName: "claimableByAsset" as const }],
    allowFailure: false,
  });
  const balance = useBalance({ address: target.address, chainId: target.chain.id });
  const failure = reads.error ?? balance.error;
  const value = reads.data === undefined || balance.data === undefined ? undefined : shortfallFromBalances(reads.data[0], reads.data[1], balance.data.value);
  return (
    <Frame target={target}>
      <ReadingRow reading={{ info, value }} error={failure === null ? null : firstLine(failure.message)} />
    </Frame>
  );
}

export function ShortfallCard() {
  return (
    <>
      {configuredTargets(deployments).map((target) =>
        target.version === "v3" ? <V3Shortfall key={target.address} target={target} /> : <V2Shortfall key={target.address} target={target} />,
      )}
    </>
  );
}

import { chainById, explorerAddress } from "@secondline/protocol";

import { Banner } from "@/components/orders/notice";
import { DeploymentCard, DeploymentCardV3 } from "@/components/proof/deployment-card";
import { PreflightCard } from "@/components/proof/preflight-card";
import { ShortfallCard } from "@/components/proof/shortfall-card";
import { SmokeCard } from "@/components/proof/smoke-card";
import { Card } from "@/components/orv";
import { PageHeader, TABLE, TBODY, THEAD_ROW } from "@/components/pages/PageHeader";
import { PROOF } from "@/content/proof";
import { tokenPinFor } from "@/lib/assets";
import { deployments } from "@/lib/deployment";
import { deploymentRecord, deploymentRecordV3, preflightRecord, smokeRecord, smokeRecordV3 } from "@/lib/evidence";
import { sameAddress } from "@/lib/escrow";

const PUBLIC_CHAINS = [1990, 1983];

export const metadata = { title: "Proof · SECONDLINE" };

const LIMITS = [
  "Not audited. Pilot deposits are capped per order by an immutable contract setting.",
  "A matching hash proves the exact bytes of a package, not the quality, completeness, authorship or legal transfer of the work.",
  "v2: an unreachable resolver can lock a disputed milestone until both parties settle mutually.",
  "v3: if the resolver does not rule within 14 days, either party can settle the disputed milestone as an even split.",
  "v3: QUSDC's issuer can burn tokens from any address, including the escrow. The contract cannot prevent this; the shortfall check below shows it.",
  "Private files never touch the chain. The app cannot enforce or revoke off-chain access.",
  "Signed quotes stay usable until they expire or the order revision changes.",
];

export default function ProofPage() {
  const live = deployments.v2;
  const contractUrl = live === null ? undefined : explorerAddress(live.chain, live.address);
  const records = [...new Set([deployments.chain.id, ...PUBLIC_CHAINS])].flatMap((chainId) => {
    const record = deploymentRecord(chainId);
    return record === null ? [] : [{ record, smoke: smokeRecord(chainId) }];
  });
  const v3Records = [...new Set([deployments.chain.id, ...PUBLIC_CHAINS])].flatMap((chainId) => {
    const record = deploymentRecordV3(chainId);
    return record === null ? [] : [{ record, smoke: smokeRecordV3(chainId) }];
  });
  const preflights = PUBLIC_CHAINS.flatMap((chainId) => {
    const record = preflightRecord(chainId);
    return record === null ? [] : [record];
  });
  const smokeTitle = (chainId: number, asset: string) => {
    const pin = tokenPinFor(chainById(chainId) ?? deployments.chain);
    return pin !== null && sameAddress(asset, pin.address) ? `${pin.symbol} handoff smoke run` : "v3 handoff smoke run";
  };
  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 p-6 max-[809.98px]:p-4">
      <PageHeader title="Proof" description="What is deployed, what is tested, and what is not. Demonstration data is kept apart from real pilot use." />
      <Card radius={12} className="flex flex-col gap-2 p-5">
        <p className="t-label">Deployment</p>
        <p className="text-[13px]">Network: {deployments.chain.name} (chain {deployments.chain.id})</p>
        {live === null ? (
          <Banner tone="warning">{deployments.reason}</Banner>
        ) : (
          <p className="text-[13px]">Escrow: <a className="font-mono text-primary hover:underline" href={contractUrl} target="_blank" rel="noreferrer">{live.address}</a> · from block {live.fromBlock.toString()}</p>
        )}
      </Card>
      {records.length === 0 && v3Records.length === 0 ? (
        <Banner tone="info">No public-chain deployment is recorded yet. Records appear here from the deployment files written after each deploy.</Banner>
      ) : (
        records.map(({ record, smoke }) => (
          <div key={record.chainId} className="flex flex-col gap-3">
            <DeploymentCard record={record} />
            {smoke === null ? null : <SmokeCard record={smoke} />}
          </div>
        ))
      )}
      {v3Records.map(({ record, smoke }) => (
        <div key={`v3-${record.chainId}`} className="flex flex-col gap-3">
          <DeploymentCardV3 record={record} />
          {smoke === null ? null : <SmokeCard record={smoke} title={smokeTitle(record.chainId, smoke.asset)} />}
        </div>
      ))}
      {preflights.map((record) => <PreflightCard key={`pre-${record.chainId}`} record={record} />)}
      <ShortfallCard />
      <Card radius={12} className="overflow-x-auto p-0">
        <table className={TABLE}>
          <thead><tr className={THEAD_ROW}><th scope="col">Tested property</th><th scope="col">What it shows</th><th scope="col">Source</th></tr></thead>
          <tbody className={TBODY}>
            {PROOF.map((item) => (
              <tr key={item.title}><td className="font-medium">{item.title}</td><td className="text-orv-ink-2">{item.statement}</td><td className="font-mono text-[12px]">{item.source}</td></tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card radius={12} className="flex flex-col gap-2 p-5">
        <p className="t-label">Pilot usage</p>
        <p className="text-[13px] text-orv-ink-2">No pilot orders are recorded yet. Real usage will be listed here with transaction links once it exists; internal demo wallets are excluded.</p>
      </Card>
      <Card radius={12} className="flex flex-col gap-3 p-5">
        <p className="t-label">Limits</p>
        <ul className="flex flex-col gap-2 text-[13px] leading-[1.5] text-orv-ink-2">{LIMITS.map((limit) => <li key={limit}>{limit}</li>)}</ul>
      </Card>
    </div>
  );
}

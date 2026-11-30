import { chainById, explorerAddress, explorerTx, formatAmount } from "@secondline/protocol";

import { Card, Chip } from "@/components/orv";
import { durationText } from "@/lib/duration";
import type { DeploymentRecord } from "@/lib/evidence";

function Row({ label, children }: { readonly label: string; readonly children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[180px_minmax(0,1fr)] gap-3 border-t border-border py-2 text-[13px] first:border-t-0 max-[809.98px]:grid-cols-1 max-[809.98px]:gap-1">
      <span className="text-orv-ink-2">{label}</span>
      <span className="min-w-0 break-all">{children}</span>
    </div>
  );
}

export function DeploymentCard({ record }: { readonly record: DeploymentRecord }) {
  const chain = chainById(record.chainId);
  const link = (url: string | undefined, text: string) =>
    url === undefined ? <span className="font-mono">{text}</span> : <a href={url} target="_blank" rel="noreferrer" className="font-mono text-primary hover:underline">{text}</a>;
  return (
    <Card radius={12} className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <p className="t-label">{chain?.name ?? `Chain ${record.chainId}`} deployment</p>
        <Chip tone={record.sourceVerified ? "success" : "warning"} dot>{record.sourceVerified ? "Source verified" : "Source not verified"}</Chip>
      </div>
      <Row label="Escrow">{link(chain === undefined ? undefined : explorerAddress(chain, record.escrow), record.escrow)}</Row>
      <Row label="Deploy transaction">{link(chain === undefined ? undefined : explorerTx(chain, record.deployTx), record.deployTx)}</Row>
      <Row label="Block">{record.deployBlock}</Row>
      <Row label="Per-order cap">{formatAmount(BigInt(record.nativeCap), 18, "QIE")}</Row>
      <Row label="Review · grace">{durationText(record.reviewPeriodSeconds)} · {durationText(record.gracePeriodSeconds)}</Row>
      <Row label="Runtime code keccak"><span className="font-mono">{record.runtimeCodeKeccak}</span></Row>
      <Row label="Build">{record.compiler} · EVM {record.evmVersion} · commit <span className="font-mono">{record.commit.slice(0, 12)}</span></Row>
      <Row label="Recorded">{record.recordedAt}</Row>
    </Card>
  );
}

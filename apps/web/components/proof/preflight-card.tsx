import { chainById, explorerAddress, explorerTx } from "@secondline/protocol";

import { Card, Chip } from "@/components/orv";
import { Row } from "@/components/proof/deployment-card";
import type { PreflightRecord } from "@/lib/evidence";
import { preflightChecks, preflightHolds } from "@/lib/preflight";

function ExternalLink({ href, children }: { readonly href: string | undefined; readonly children: string }) {
  return href === undefined ? <span className="font-mono">{children}</span> : <a href={href} target="_blank" rel="noreferrer" className="font-mono text-primary hover:underline">{children}</a>;
}

export function PreflightCard({ record }: { readonly record: PreflightRecord }) {
  const chain = chainById(record.chainId);
  const checks = preflightChecks(record);
  const passed = record.passed === true && preflightHolds(record);
  const waiting = record.transfer === null && !record.passed;
  return (
    <Card radius={12} className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <p className="t-label">{record.symbol} preflight</p>
        <Chip tone={passed ? "success" : "warning"} dot>{passed ? "Passed" : waiting ? "In progress" : "Not passed"}</Chip>
      </div>
      <Row label="Token"><ExternalLink href={chain === undefined ? undefined : explorerAddress(chain, record.token)}>{record.token}</ExternalLink></Row>
      {checks.map((check) => (
        <Row key={check.label} label={check.label}>
          <span className="flex flex-wrap items-center gap-2">
            <Chip tone={check.ok === true ? "success" : check.ok === false ? "danger" : "warning"} dot>{check.ok === true ? "Pass" : check.ok === false ? "Fail" : "Waiting"}</Chip>
            <span>{check.value}</span>
          </span>
        </Row>
      ))}
      <Row label="Token code keccak"><span className="font-mono">{record.codeKeccak}</span></Row>
      <Row label="Listing"><ExternalLink href={record.listingUrl}>{record.listingUrl}</ExternalLink></Row>
      {record.transfer === null ? null : (
        <Row label="Test transfer">
          <ExternalLink href={chain === undefined ? undefined : explorerTx(chain, record.transfer.tx)}>{record.transfer.tx}</ExternalLink>
          <span className="block text-orv-ink-2">to {record.recipient}</span>
        </Row>
      )}
      <Row label="Checked">{record.checkedAt}</Row>
      <Row label="Recorded">{record.recordedAt}</Row>
    </Card>
  );
}

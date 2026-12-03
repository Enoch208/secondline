import { chainById, explorerAddress, explorerTx } from "@secondline/protocol";

import { Card, Chip } from "@/components/orv";
import { Row } from "@/components/proof/deployment-card";
import type { PreflightRecord } from "@/lib/evidence";

function ExternalLink({ href, children }: { readonly href: string | undefined; readonly children: string }) {
  return href === undefined ? <span className="font-mono">{children}</span> : <a href={href} target="_blank" rel="noreferrer" className="font-mono text-primary hover:underline">{children}</a>;
}

export function PreflightCard({ record }: { readonly record: PreflightRecord }) {
  const chain = chainById(record.chainId);
  const passed = record.passed === true;
  return (
    <Card radius={12} className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <p className="t-label">{record.symbol} preflight</p>
        <Chip tone={passed ? "success" : "warning"} dot>{passed ? "Passed" : "Not passed"}</Chip>
      </div>
      <Row label="Token"><ExternalLink href={chain === undefined ? undefined : explorerAddress(chain, record.token)}>{record.token}</ExternalLink></Row>
      <Row label="Symbol · decimals">{record.symbol} · {record.decimals}</Row>
      <Row label="Token code keccak"><span className="font-mono">{record.codeKeccak}</span></Row>
      <Row label="Proxy implementation slot">{record.proxyImplementationSlotEmpty ? "Empty" : "Set"}</Row>
      <Row label="Total supply">{record.totalSupply} units</Row>
      <Row label="Listing"><ExternalLink href={record.listingUrl}>{record.listingUrl}</ExternalLink></Row>
      <Row label="Test transfer">
        {record.transfer === null ? (
          "Waiting for the test transfer"
        ) : (
          <>
            <ExternalLink href={chain === undefined ? undefined : explorerTx(chain, record.transfer.tx)}>{record.transfer.tx}</ExternalLink>
            <span className="block text-orv-ink-2">{record.transfer.units} units to {record.recipient} · balance after {record.transfer.balanceAfter}</span>
          </>
        )}
      </Row>
      <Row label="Checked">{record.checkedAt}</Row>
      <Row label="Recorded">{record.recordedAt}</Row>
    </Card>
  );
}

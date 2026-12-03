"use client";

import { useQueries } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useConnection, usePublicClient } from "wagmi";

import { Card, OrvButton } from "@/components/orv";
import { TABLE, TBODY, THEAD_ROW } from "@/components/pages/PageHeader";
import { configuredTargets, createTarget, deployments, type EscrowVersion } from "@/lib/deployment";
import { participantOrderIds } from "@/lib/logs";
import { mergeOrderRefs, orderPath } from "@/lib/routes";

import { OrderRow } from "./order-row";

export function OrderLookup() {
  const router = useRouter();
  const versions = configuredTargets(deployments).map((target) => target.version);
  const [value, setValue] = useState("");
  const [chosen, setChosen] = useState<EscrowVersion | null>(null);
  const version = chosen ?? createTarget(deployments)?.version ?? null;
  const valid = /^\d+$/.test(value.trim());
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid && version !== null) router.push(orderPath(version, value.trim()));
      }}
    >
      {versions.length > 1 ? (
        <select
          value={version ?? ""}
          onChange={(event) => setChosen(event.target.value === "v3" ? "v3" : "v2")}
          aria-label="Escrow version"
          className="h-9 rounded-full border border-input bg-card px-3 font-mono text-[13px]"
        >
          {versions.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      ) : null}
      <input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        inputMode="numeric"
        placeholder="Order ID"
        aria-label="Order ID"
        className="h-9 w-28 rounded-full border border-input bg-card px-4 font-mono text-[13px]"
      />
      <OrvButton size="sm" variant="secondary" type="submit" disabled={!valid || version === null}>
        Open
      </OrvButton>
    </form>
  );
}

function Message({ children, tone = "muted" }: { readonly children: string; readonly tone?: "muted" | "danger" }) {
  return <p role={tone === "danger" ? "alert" : undefined} className={tone === "danger" ? "p-4 text-[13px] text-orv-danger" : "p-4 text-[13px] text-orv-ink-2"}>{children}</p>;
}

export function OrderList() {
  const connection = useConnection();
  const client = usePublicClient({ chainId: deployments.chain.id });
  const account = connection.address;
  const targets = configuredTargets(deployments);
  const scans = useQueries({
    queries: targets.map((target) => ({
      queryKey: ["participant-orders", target.chain.id, target.version, target.address, account],
      enabled: client !== undefined && account !== undefined,
      queryFn: () => (client !== undefined && account !== undefined ? participantOrderIds(client, target, account) : Promise.resolve([])),
    })),
  });
  const idsFor = (version: EscrowVersion) => {
    const index = targets.findIndex((target) => target.version === version);
    return index < 0 ? [] : scans[index]?.data ?? [];
  };
  const refs = mergeOrderRefs(idsFor("v2"), idsFor("v3"));
  const loaded = scans.length > 0 && scans.every((scan) => scan.data !== undefined);
  const loading = scans.some((scan) => scan.isFetching) && !loaded;
  const failure = scans.find((scan) => scan.error !== null)?.error ?? null;
  return (
    <Card radius={12} className="overflow-x-auto p-0">
      <table className={TABLE}>
        <thead>
          <tr className={THEAD_ROW}>
            <th scope="col">Order</th>
            <th scope="col">Status</th>
            <th scope="col" className="text-right">Funded</th>
            <th scope="col" className="text-right">In escrow</th>
            <th scope="col" className="text-right">Milestones done</th>
            <th scope="col">Revision</th>
          </tr>
        </thead>
        <tbody className={TBODY}>{refs.map((ref) => <OrderRow key={`${ref.version}-${ref.id}`} reference={ref} />)}</tbody>
      </table>
      {loading ? <div className="h-24 animate-pulse bg-orv-ink-4 motion-reduce:animate-none" /> : null}
      {targets.length === 0 ? <Message>Order history appears once the escrow is deployed.</Message> : null}
      {targets.length > 0 && account === undefined ? (
        <Message>Connect a wallet to list orders where you are the customer, the original provider or a replacement.</Message>
      ) : null}
      {failure !== null ? <Message tone="danger">{`Could not scan logs (${failure.message.split("\n")[0]}). Open an order by ID instead.`}</Message> : null}
      {loaded && refs.length === 0 ? <Message>No orders for this wallet yet.</Message> : null}
    </Card>
  );
}

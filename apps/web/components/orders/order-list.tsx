"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useConnection, usePublicClient } from "wagmi";

import { Card, OrvButton } from "@/components/orv";
import { TABLE, TBODY, THEAD_ROW } from "@/components/pages/PageHeader";
import { deployments } from "@/lib/deployment";
import { EscrowProvider } from "@/lib/escrow-context";
import { participantOrderIds } from "@/lib/logs";

import { OrderRow } from "./order-row";

export function OrderLookup() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const valid = /^\d+$/.test(value.trim());
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) router.push(`/orders/${value.trim()}`);
      }}
    >
      <input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        inputMode="numeric"
        placeholder="Order ID"
        aria-label="Order ID"
        className="h-9 w-28 rounded-full border border-input bg-card px-4 font-mono text-[13px]"
      />
      <OrvButton size="sm" variant="secondary" type="submit" disabled={!valid}>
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
  const target = deployments.v2;
  const ids = useQuery({
    queryKey: ["participant-orders", deployments.chain.id, target?.address, account],
    enabled: target !== null && client !== undefined && account !== undefined,
    queryFn: () => (target !== null && client !== undefined && account !== undefined ? participantOrderIds(client, target, account) : Promise.resolve([])),
  });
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
        <tbody className={TBODY}><EscrowProvider version="v2">{ids.data?.map((id) => <OrderRow key={id.toString()} orderId={id} />)}</EscrowProvider></tbody>
      </table>
      {ids.isFetching && ids.data === undefined ? <div className="h-24 animate-pulse bg-orv-ink-4 motion-reduce:animate-none" /> : null}
      {target === null ? <Message>Order history appears once the escrow is deployed.</Message> : null}
      {target !== null && account === undefined ? (
        <Message>Connect a wallet to list orders where you are the customer, the original provider or a replacement.</Message>
      ) : null}
      {ids.error !== null ? <Message tone="danger">{`Could not scan logs (${ids.error.message.split("\n")[0]}). Open an order by ID instead.`}</Message> : null}
      {ids.data?.length === 0 ? <Message>No orders for this wallet yet.</Message> : null}
    </Card>
  );
}

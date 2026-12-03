"use client";

import Link from "next/link";
import type { Address } from "viem";
import { useConnection } from "wagmi";

import { Banner } from "@/components/orders/notice";
import { amountText, OrderChip } from "@/components/orders/status";
import { OrvButton } from "@/components/orv";
import { PageHeader } from "@/components/pages/PageHeader";
import { Tile, TileSkeleton } from "@/components/pages/Tile";
import { CopyHex } from "@/components/ui/mono";
import { QieName } from "@/components/ui/qie-name";
import { orderActions } from "@/lib/actions";
import { assetInfo } from "@/lib/assets";
import { deployments } from "@/lib/deployment";
import { useEscrowTarget } from "@/lib/escrow-context";
import { roleOf } from "@/lib/order-model";
import { handoffPath } from "@/lib/routes";
import { useClockState } from "@/lib/use-periods";
import { useOrder } from "@/lib/use-order";

import { MilestonesCard } from "./milestones-card";
import { OrderActions } from "./order-actions";
import { Timeline } from "./timeline";
import { WithdrawCard } from "./withdraw-card";

function Party({ label, address }: { readonly label: string; readonly address: Address }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="t-micro text-orv-ink-2">{label}</span>
      <CopyHex value={address} label={label} />
      <QieName address={address} />
    </span>
  );
}

export function OrderDetail({ orderId }: { readonly orderId: bigint }) {
  const connection = useConnection();
  const target = useEscrowTarget();
  const state = useOrder(orderId);
  const { clock, error: clockError } = useClockState();
  const shell = (body: React.ReactNode) => <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 p-6 max-[809.98px]:p-4">{body}</div>;
  if (state.status === "unavailable") return shell(<><PageHeader title={`Order #${orderId}`} /><Banner tone="warning">{deployments.reason}</Banner></>);
  if (state.status === "missing") return shell(<><PageHeader title={`Order #${orderId}`} /><Banner tone="warning">No order exists with this ID on this contract.</Banner></>);
  if (state.status === "error") return shell(<><PageHeader title={`Order #${orderId}`} /><Banner tone="danger">{`Could not read this order from ${deployments.chain.name}: ${state.message}`}</Banner></>);
  if (state.status === "loading" || target === null) return shell(<><PageHeader title={`Order #${orderId}`} description="Reading from chain…" /><TileSkeleton /></>);
  const { order, milestones, refetch } = state;
  const info = assetInfo(target.chain, order.asset);
  const role = roleOf(order, milestones, connection.address);
  const version = `${order.revision}:${order.terminalCount}`;
  return shell(
    <>
      <PageHeader
        title={`Order #${orderId}`}
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Party label="Customer" address={order.customer} />
            <Party label="Original provider" address={order.originalProvider} />
            <Party label="Resolver" address={order.resolver} />
          </span>
        }
        actions={
          <>
            <OrderChip status={order.status} />
            {role === "customer" && order.status === "Active" ? (
              <OrvButton size="sm" variant="secondary" asChild>
                <Link href={handoffPath(target.version, orderId)}>Hand off work</Link>
              </OrvButton>
            ) : null}
          </>
        }
      />
      <section aria-label="Balances" className="grid grid-cols-4 gap-3 max-[1199.98px]:grid-cols-2">
        <Tile accent label="In escrow" value={amountText(order.remaining, info)} sub="Unfinished milestones only" />
        <Tile label="Paid to providers" value={amountText(order.providerAllocated, info)} sub="Allocated as withdrawable credit" />
        <Tile label="Credited to customer" value={amountText(order.customerRefundAllocated, info)} sub="Refunds and handoff savings" />
        <Tile label="Funded" value={amountText(order.funded, info)} sub={`Revision ${order.revision} · ${order.terminalCount}/${order.milestoneCount} done`} />
      </section>
      {clockError === null ? null : <Banner tone="danger">{clockError}</Banner>}
      <WithdrawCard version={version} />
      <OrderActions order={order} actions={connection.address === undefined || clock === null ? [] : orderActions(order, connection.address, clock.now)} onDone={refetch} />
      <MilestonesCard order={order} milestones={milestones} account={connection.address} clock={clock} clockError={clockError} contract={target.address} onDone={refetch} />
      <Timeline orderId={orderId} version={version} />
    </>,
  );
}

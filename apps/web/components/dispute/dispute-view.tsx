"use client";

import { milestoneLabel } from "@secondline/protocol";
import { useConnection } from "wagmi";

import { Banner } from "@/components/orders/notice";
import { amountText, MilestoneChip, timeText } from "@/components/orders/status";
import { PageHeader } from "@/components/pages/PageHeader";
import { Tile, TileSkeleton } from "@/components/pages/Tile";
import { CopyHex } from "@/components/ui/mono";
import { reviewEndsAt, stalledAt, type Clock } from "@/lib/actions";
import { assetInfo } from "@/lib/assets";
import { deployments } from "@/lib/deployment";
import { useEscrowTarget } from "@/lib/escrow-context";
import type { MilestoneView, OrderView } from "@/lib/order-model";
import { useClockState } from "@/lib/use-periods";
import { useOrder } from "@/lib/use-order";

import { MutualCard } from "./mutual-card";
import { MutualV3 } from "./mutual-v3";
import { ResolverCard } from "./resolver-card";
import { StalledCard } from "./stalled-card";

const dateOf = (seconds: bigint) => timeText(seconds).split(",")[0] ?? "—";

function TimingTiles({ order, milestone, clock, deadline, v3 }: { readonly order: OrderView; readonly milestone: MilestoneView; readonly clock: Clock | null; readonly deadline: bigint | null; readonly v3: boolean }) {
  if (v3) {
    const deadlineSub = deadline !== null ? `${timeText(deadline)} · then either party can settle without the resolver` : milestone.status === "Disputed" ? "Reading the resolution window…" : "Not disputed";
    return (
      <>
        <Tile label="Resolver deadline" value={deadline === null ? "—" : dateOf(deadline)} sub={deadlineSub} />
        <Tile label="Milestone version" value={milestone.version?.toString() ?? "—"} sub="Settlements bind this version" />
      </>
    );
  }
  const reviewEnds = clock === null ? null : reviewEndsAt(milestone, clock);
  return (
    <>
      <Tile label="Submitted" value={dateOf(milestone.submittedAt)} sub={reviewEnds === null ? "Reading review window…" : `Review closed ${timeText(reviewEnds)}`} />
      <Tile label="Revision" value={order.revision.toString()} sub="Settlements bind this revision" />
    </>
  );
}

export function DisputeView({ orderId, milestoneId }: { readonly orderId: bigint; readonly milestoneId: number }) {
  const connection = useConnection();
  const target = useEscrowTarget();
  const state = useOrder(orderId);
  const { clock, error: clockError } = useClockState();
  const title = `Dispute · order #${orderId} · ${milestoneLabel(milestoneId)}`;
  const shell = (body: React.ReactNode) => <div className="mx-auto flex w-full max-w-[960px] flex-col gap-6 p-6 max-[809.98px]:p-4"><PageHeader title={title} description="A named resolver can split only this disputed milestone. Nothing else in the order is reachable from here." />{body}</div>;
  if (state.status === "unavailable" || target === null) return shell(<Banner tone="warning">{deployments.reason}</Banner>);
  if (state.status === "missing") return shell(<Banner tone="warning">No order exists with this ID on this contract.</Banner>);
  if (state.status === "error") return shell(<Banner tone="danger">{state.message}</Banner>);
  if (state.status === "loading") return shell(<TileSkeleton />);
  const milestone = state.milestones[milestoneId];
  if (milestone === undefined) return shell(<Banner tone="warning">This milestone does not exist.</Banner>);
  const isResolver = connection.address !== undefined && connection.address.toLowerCase() === state.order.resolver.toLowerCase();
  const info = assetInfo(target.chain, state.order.asset);
  const v3 = target.version === "v3";
  const deadline = clock === null ? null : stalledAt(milestone, clock);
  const shared = { order: state.order, milestone, contract: target.address, chainId: target.chain.id, onDone: state.refetch };
  return shell(
    <>
      <section className="grid grid-cols-3 gap-3 max-[809.98px]:grid-cols-1">
        <Tile accent label="Disputed amount" value={amountText(milestone.amount, info)} sub="Locked until resolved" />
        <TimingTiles order={state.order} milestone={milestone} clock={clock} deadline={deadline} v3={v3} />
      </section>
      {clockError === null ? null : <Banner tone="danger">{clockError}</Banner>}
      <div className="flex flex-wrap items-center gap-4 text-[13px]">
        <MilestoneChip status={milestone.status} />
        <span className="inline-flex items-center gap-1.5"><span className="text-orv-ink-2">Evidence</span><CopyHex value={milestone.evidenceHash} label="evidence hash" /></span>
        <span className="inline-flex items-center gap-1.5"><span className="text-orv-ink-2">Resolver</span><CopyHex value={state.order.resolver} label="resolver" /></span>
      </div>
      {milestone.status !== "Disputed" ? (
        <Banner tone="info">{`This milestone is ${milestone.status}, not disputed.`}</Banner>
      ) : v3 ? (
        <>
          {isResolver ? <ResolverCard order={state.order} milestone={milestone} onDone={state.refetch} /> : null}
          <StalledCard order={state.order} milestone={milestone} deadline={deadline} now={clock?.now ?? null} account={connection.address} onDone={state.refetch} />
          <MutualV3 {...shared} now={clock?.now ?? null} />
        </>
      ) : (
        <>
          {isResolver ? <ResolverCard order={state.order} milestone={milestone} onDone={state.refetch} /> : null}
          <MutualCard {...shared} />
          <Banner tone="warning">If the resolver never acts and the parties cannot agree, these funds stay locked. This is a disclosed pilot limitation.</Banner>
        </>
      )}
    </>,
  );
}

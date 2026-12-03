"use client";

import { milestoneLabel } from "@secondline/protocol";
import { useConnection } from "wagmi";

import { Banner } from "@/components/orders/notice";
import { amountText, MilestoneChip, timeText } from "@/components/orders/status";
import { PageHeader } from "@/components/pages/PageHeader";
import { Tile, TileSkeleton } from "@/components/pages/Tile";
import { CopyHex } from "@/components/ui/mono";
import { reviewEndsAt } from "@/lib/actions";
import { assetInfo } from "@/lib/assets";
import { deployments } from "@/lib/deployment";
import { useEscrowTarget } from "@/lib/escrow-context";
import { useClock } from "@/lib/use-periods";
import { useOrder } from "@/lib/use-order";

import { MutualCard } from "./mutual-card";
import { ResolverCard } from "./resolver-card";

export function DisputeView({ orderId, milestoneId }: { readonly orderId: bigint; readonly milestoneId: number }) {
  const connection = useConnection();
  const target = useEscrowTarget();
  const state = useOrder(orderId);
  const clock = useClock();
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
  const reviewEnds = clock === null ? null : reviewEndsAt(milestone, clock);
  return shell(
    <>
      <section className="grid grid-cols-3 gap-3 max-[809.98px]:grid-cols-1">
        <Tile accent label="Disputed amount" value={amountText(milestone.amount, info)} sub="Locked until resolved" />
        <Tile label="Submitted" value={timeText(milestone.submittedAt).split(",")[0] ?? "—"} sub={reviewEnds === null ? "Reading review window…" : `Review closed ${timeText(reviewEnds)}`} />
        <Tile label="Revision" value={state.order.revision.toString()} sub="Settlements bind this revision" />
      </section>
      <div className="flex flex-wrap items-center gap-4 text-[13px]">
        <MilestoneChip status={milestone.status} />
        <span className="inline-flex items-center gap-1.5"><span className="text-orv-ink-2">Evidence</span><CopyHex value={milestone.evidenceHash} label="evidence hash" /></span>
        <span className="inline-flex items-center gap-1.5"><span className="text-orv-ink-2">Resolver</span><CopyHex value={state.order.resolver} label="resolver" /></span>
      </div>
      {milestone.status !== "Disputed" ? (
        <Banner tone="info">{`This milestone is ${milestone.status}, not disputed.`}</Banner>
      ) : (
        <>
          {isResolver ? <ResolverCard order={state.order} milestone={milestone} onDone={state.refetch} /> : null}
          <MutualCard order={state.order} milestone={milestone} contract={target.address} chainId={target.chain.id} onDone={state.refetch} />
          <Banner tone="warning">If the resolver never acts and the parties cannot agree, these funds stay locked. This is a disclosed pilot limitation.</Banner>
        </>
      )}
    </>,
  );
}

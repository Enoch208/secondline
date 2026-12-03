"use client";

import { useState } from "react";
import { useConnection } from "wagmi";

import { Banner } from "@/components/orders/notice";
import { PageHeader } from "@/components/pages/PageHeader";
import { TileSkeleton } from "@/components/pages/Tile";
import { deployments } from "@/lib/deployment";
import { useEscrowTarget } from "@/lib/escrow-context";
import { useClockState } from "@/lib/use-periods";
import { useOrder } from "@/lib/use-order";

import { ConsentTab } from "./consent-tab";
import { ExecuteTab } from "./execute-tab";
import { PackageTab } from "./package-tab";
import { QuoteTab } from "./quote-tab";

const TABS = [
  { id: "package", label: "1 · Package", who: "Customer" },
  { id: "quote", label: "2 · Quote", who: "Replacement" },
  { id: "consent", label: "3 · Consent", who: "Outgoing provider" },
  { id: "execute", label: "4 · Execute", who: "Customer" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function HandoffView({ orderId, preselect }: { readonly orderId: bigint; readonly preselect: number | null }) {
  const connection = useConnection();
  const target = useEscrowTarget();
  const state = useOrder(orderId);
  const { clock, error: clockError } = useClockState();
  const isCustomer = state.status === "ready" && connection.address?.toLowerCase() === state.order.customer.toLowerCase();
  const [tab, setTab] = useState<TabId>(isCustomer ? "package" : "quote");
  const header = (
    <PageHeader
      title={`Hand off order #${orderId}`}
      description="Move unfinished milestones to a new provider without a new order. Every step happens in the participant's own wallet; files move privately between you."
    />
  );
  const shell = (body: React.ReactNode) => <div className="mx-auto flex w-full max-w-[960px] flex-col gap-6 p-6 max-[809.98px]:p-4">{header}{body}</div>;
  if (state.status === "unavailable" || target === null) return shell(<Banner tone="warning">{deployments.reason}</Banner>);
  if (state.status === "missing") return shell(<Banner tone="warning">No order exists with this ID on this contract.</Banner>);
  if (state.status === "error") return shell(<Banner tone="danger">{state.message}</Banner>);
  if (state.status === "loading") return shell(<TileSkeleton />);
  if (state.order.status !== "Active") return shell(<Banner tone="warning">Only active orders can hand off work.</Banner>);
  const shared = { order: state.order, milestones: state.milestones, contract: target.address, chainId: target.chain.id, version: target.version };
  return shell(
    <>
      <div role="tablist" aria-label="Handoff steps" className="flex w-fit flex-wrap rounded-lg border border-border p-0.5">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
            className="h-8 cursor-pointer rounded-md px-3 text-[12px] font-medium text-orv-ink-2 aria-pressed:cursor-default aria-pressed:bg-orv-ink-4 aria-pressed:text-foreground"
          >
            {item.label}
            <span className="ml-1.5 hidden text-orv-ink-3 sm:inline">{item.who}</span>
          </button>
        ))}
      </div>
      {clockError === null ? null : <Banner tone="danger">{clockError}</Banner>}
      <div className="orv-swap" key={tab}>
        {tab === "package" ? <PackageTab {...shared} preselect={preselect} /> : null}
        {tab === "quote" ? <QuoteTab {...shared} /> : null}
        {tab === "consent" ? <ConsentTab {...shared} clock={clock} /> : null}
        {tab === "execute" ? <ExecuteTab {...shared} clock={clock} onDone={state.refetch} /> : null}
      </div>
    </>,
  );
}

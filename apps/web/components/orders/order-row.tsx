"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { useOrder } from "@/lib/use-order";

import { amountText, OrderStatusText } from "./status";

export function OrderRow({ orderId }: { readonly orderId: bigint }) {
  const state = useOrder(orderId);
  const router = useRouter();
  const href = `/orders/${orderId}`;
  return (
    <tr className="cursor-pointer hover:bg-orv-ink-4" onClick={() => router.push(href)}>
      <td>
        <Link href={href} className="font-mono font-medium text-foreground hover:underline">
          #{orderId.toString()}
        </Link>
      </td>
      {state.status === "ready" ? (
        <>
          <td><OrderStatusText status={state.order.status} /></td>
          <td className="text-right">{amountText(state.order.funded, state.order.asset)}</td>
          <td className="text-right">{amountText(state.order.remaining, state.order.asset)}</td>
          <td className="text-right">{state.order.terminalCount}/{state.order.milestoneCount}</td>
          <td className="font-mono text-orv-ink-2">rev {state.order.revision.toString()}</td>
        </>
      ) : (
        <td colSpan={5} className="text-orv-ink-2">{state.status === "error" ? state.message : state.status === "missing" ? "Not found" : "Reading from chain…"}</td>
      )}
    </tr>
  );
}

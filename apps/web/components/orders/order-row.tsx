"use client";

import { NATIVE_ASSET } from "@secondline/protocol";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Chip } from "@/components/orv";
import { EscrowProvider } from "@/lib/escrow-context";
import { orderPath, type OrderRef } from "@/lib/routes";
import { useAssetInfo } from "@/lib/use-asset-info";
import { useOrder } from "@/lib/use-order";

import { amountText, OrderStatusText } from "./status";

function Row({ reference }: { readonly reference: OrderRef }) {
  const state = useOrder(reference.id);
  const info = useAssetInfo(state.status === "ready" ? state.order.asset : NATIVE_ASSET);
  const router = useRouter();
  const href = orderPath(reference.version, reference.id);
  return (
    <tr className="cursor-pointer hover:bg-orv-ink-4" onClick={() => router.push(href)}>
      <td>
        <span className="inline-flex items-center gap-2">
          <Link href={href} className="font-mono font-medium text-foreground hover:underline">
            #{reference.id.toString()}
          </Link>
          <Chip>{reference.version}</Chip>
        </span>
      </td>
      {state.status === "ready" ? (
        <>
          <td><OrderStatusText status={state.order.status} /></td>
          <td className="text-right">{amountText(state.order.funded, info)}</td>
          <td className="text-right">{amountText(state.order.remaining, info)}</td>
          <td className="text-right">{state.order.terminalCount}/{state.order.milestoneCount}</td>
          <td className="font-mono text-orv-ink-2">rev {state.order.revision.toString()}</td>
        </>
      ) : (
        <td colSpan={5} className="text-orv-ink-2">{state.status === "error" ? state.message : state.status === "missing" ? "Not found" : "Reading from chain…"}</td>
      )}
    </tr>
  );
}

export function OrderRow({ reference }: { readonly reference: OrderRef }) {
  return (
    <EscrowProvider version={reference.version}>
      <Row reference={reference} />
    </EscrowProvider>
  );
}

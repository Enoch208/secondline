import type { Hash, TransactionReceipt } from "viem";

import type { TxFailure } from "./tx-errors";

export type TxPhase =
  | { readonly kind: "idle" }
  | { readonly kind: "simulating" }
  | { readonly kind: "signing" }
  | { readonly kind: "pending"; readonly hash: Hash }
  | { readonly kind: "confirmed"; readonly hash: Hash; readonly receipt: TransactionReceipt }
  | { readonly kind: "reverted"; readonly hash: Hash }
  | { readonly kind: "cancelled"; readonly hash: Hash }
  | { readonly kind: "unknown"; readonly hash: Hash; readonly message: string }
  | { readonly kind: "failed"; readonly failure: TxFailure };

export type ReceiptWait = (onCancelled: () => void) => Promise<TransactionReceipt>;

export const unknownOutcomeMessage =
  "This transaction was sent, but its result could not be read. It may still confirm: open it in the explorer before trying again.";

export async function settleBroadcast(hash: Hash, wait: ReceiptWait): Promise<TxPhase> {
  let cancelled = false;
  try {
    const receipt = await wait(() => {
      cancelled = true;
    });
    if (cancelled) return { kind: "cancelled", hash };
    if (receipt.status === "success") return { kind: "confirmed", hash: receipt.transactionHash, receipt };
    return { kind: "reverted", hash: receipt.transactionHash };
  } catch (error) {
    const detail = error instanceof Error ? ` (${error.message.split("\n")[0]})` : "";
    return { kind: "unknown", hash, message: `${unknownOutcomeMessage}${detail}` };
  }
}

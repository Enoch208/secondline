import type { Hash, ReplacementReason, TransactionReceipt } from "viem";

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

export type ReceiptWait = (onReplaced: (reason: ReplacementReason) => void) => Promise<TransactionReceipt>;

export const unknownOutcomeMessage =
  "This transaction was sent, but its result could not be read. It may still confirm: open it in the explorer before trying again.";

export const replacedMessage = "A different transaction replaced this one. Check your wallet's history before trying again.";

export async function settleBroadcast(hash: Hash, wait: ReceiptWait): Promise<TxPhase> {
  const replacements: ReplacementReason[] = [];
  try {
    const receipt = await wait((reason) => {
      replacements.push(reason);
    });
    if (replacements.includes("cancelled")) return { kind: "cancelled", hash };
    if (replacements.includes("replaced")) return { kind: "unknown", hash, message: replacedMessage };
    if (receipt.status === "success") return { kind: "confirmed", hash: receipt.transactionHash, receipt };
    return { kind: "reverted", hash: receipt.transactionHash };
  } catch (error) {
    const detail = error instanceof Error ? ` (${error.message.split("\n")[0]})` : "";
    return { kind: "unknown", hash, message: `${unknownOutcomeMessage}${detail}` };
  }
}

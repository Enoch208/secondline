import {
  BaseError,
  ContractFunctionRevertedError,
  InsufficientFundsError,
  UserRejectedRequestError,
} from "viem";

export type TxFailure = { readonly kind: "rejected" | "reverted" | "funds" | "network"; readonly message: string };

export function classifyTxError(error: unknown): TxFailure {
  if (!(error instanceof BaseError)) {
    return { kind: "network", message: error instanceof Error ? error.message : "Unknown wallet error" };
  }
  if (error.walk((cause) => cause instanceof UserRejectedRequestError) !== null) {
    return { kind: "rejected", message: "You rejected the request in your wallet. Nothing was sent." };
  }
  const revert = error.walk((cause) => cause instanceof ContractFunctionRevertedError);
  if (revert instanceof ContractFunctionRevertedError) {
    const name = revert.data?.errorName ?? revert.reason ?? "unknown reason";
    return { kind: "reverted", message: `The contract refused this action (${name}). Nothing was sent.` };
  }
  if (error.walk((cause) => cause instanceof InsufficientFundsError) !== null) {
    return { kind: "funds", message: "Not enough QIE for the amount plus gas." };
  }
  return { kind: "network", message: error.shortMessage };
}

export function revertName(error: unknown): string | null {
  if (!(error instanceof BaseError)) return null;
  const revert = error.walk((cause) => cause instanceof ContractFunctionRevertedError);
  return revert instanceof ContractFunctionRevertedError ? (revert.data?.errorName ?? null) : null;
}

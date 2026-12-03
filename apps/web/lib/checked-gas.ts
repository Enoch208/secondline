import { encodeFunctionData, hexToBytes, type Abi, type Account, type Address, type Hex } from "viem";
import type { Config } from "wagmi";
import { getPublicClient } from "wagmi/actions";

type SimulatedWrite = {
  readonly address: Address;
  readonly abi: Abi;
  readonly functionName: string;
  readonly args?: readonly unknown[] | undefined;
  readonly value?: bigint | undefined;
  readonly account?: Address | Account | null | undefined;
  readonly chainId?: number | undefined;
};

const baseTransactionGas = 21_000n;
const staleHeadroom = 2_000n;
const estimateAttempts = 3;

export const staleEstimateMessage = "The QIE network returned an out-of-date gas estimate. Nothing was sent. Try again in a moment.";

function withMargin(estimate: bigint): bigint {
  return (estimate * 6n) / 5n;
}

function calldataGas(data: Hex, zeroByte: bigint, nonZeroByte: bigint): bigint {
  return hexToBytes(data).reduce((total, byte) => total + (byte === 0 ? zeroByte : nonZeroByte), 0n);
}

export function intrinsicGas(data: Hex): bigint {
  return baseTransactionGas + calldataGas(data, 4n, 16n);
}

export function staleGasFloor(data: Hex): bigint {
  const standard = calldataGas(data, 4n, 16n);
  const eip7623 = calldataGas(data, 10n, 40n);
  return baseTransactionGas + (standard > eip7623 ? standard : eip7623) + staleHeadroom;
}

export async function plausibleGas(estimate: () => Promise<bigint>, floor: bigint): Promise<bigint> {
  for (let attempt = 1; attempt <= estimateAttempts; attempt += 1) {
    const gas = await estimate();
    if (gas > floor) return withMargin(gas);
  }
  throw new Error(staleEstimateMessage);
}

export async function checkedGas(config: Config, request: SimulatedWrite): Promise<bigint> {
  const client = getPublicClient(config, { chainId: request.chainId });
  if (client === undefined || request.account === undefined || request.account === null) {
    throw new Error("No RPC or account is available for this write. Nothing was sent.");
  }
  const account = request.account;
  const data = encodeFunctionData({ abi: request.abi, functionName: request.functionName, args: request.args });
  return plausibleGas(() => client.estimateGas({ account, to: request.address, data, value: request.value }), staleGasFloor(data));
}

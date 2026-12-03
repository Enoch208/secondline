"use client";

import { escrowV3Abi } from "@secondline/protocol";
import { useMemo, useState } from "react";
import { erc20Abi, zeroAddress } from "viem";
import { useConnection, useReadContract, useReadContracts } from "wagmi";

import { tokenPinFor, type AssetInfo } from "./assets";
import { useEscrowCalls, useEscrowTarget } from "./escrow-context";
import { allowanceAfterReceipt, tokenOption, type TokenOption } from "./funding";

export function useTokenOption(): TokenOption {
  const target = useEscrowTarget();
  const calls = useEscrowCalls();
  const v3 = calls?.versioned.version === "v3" ? calls.versioned.call : undefined;
  const pin = useMemo(() => (target === null ? null : tokenPinFor(target.chain)), [target]);
  const reads = useReadContracts({
    contracts: [
      { address: v3?.address, abi: escrowV3Abi, chainId: v3?.chainId, functionName: "token" },
      { address: pin?.address, abi: erc20Abi, chainId: v3?.chainId, functionName: "decimals" },
      { address: pin?.address, abi: erc20Abi, chainId: v3?.chainId, functionName: "symbol" },
    ],
    allowFailure: false,
    query: { enabled: v3 !== undefined && pin !== null },
  });
  const failed = reads.isError && reads.data === undefined;
  return useMemo(() => {
    const read = reads.data === undefined ? null : { token: reads.data[0], decimals: reads.data[1], symbol: reads.data[2] };
    return tokenOption({ version: target?.version ?? null, pin, read, failed });
  }, [target, pin, reads.data, failed]);
}

type ReceiptPin = { readonly scope: string; readonly block: bigint };

export function useAllowance(asset: AssetInfo) {
  const target = useEscrowTarget();
  const account = useConnection().address;
  const [receipt, setReceipt] = useState<ReceiptPin | null>(null);
  const scope = `${target?.chain.id}:${target?.address}:${asset.address}:${account}`;
  const pin = receipt !== null && receipt.scope === scope ? receipt.block : null;
  const enabled = !asset.native && account !== undefined && target !== null;
  const call = {
    address: asset.address,
    abi: erc20Abi,
    chainId: target?.chain.id,
    functionName: "allowance",
    args: [account ?? zeroAddress, target?.address ?? zeroAddress],
  } as const;
  const read = useReadContract({ ...call, query: { enabled } });
  const atBlock = useReadContract({ ...call, blockNumber: pin ?? undefined, query: { enabled: enabled && pin !== null } });
  const latest = read.data === undefined || read.isFetching || read.isError ? null : read.data;
  const atReceipt = pin === null ? null : { value: atBlock.data === undefined || atBlock.isError ? null : atBlock.data, failed: atBlock.isError && !atBlock.isFetching };
  const chosen = allowanceAfterReceipt({ latest, atReceipt });
  if (receipt !== null && (pin === null || chosen.release)) setReceipt(null);
  return {
    value: chosen.value,
    failed: pin === null && read.isError && !read.isFetching,
    refetch: async () => {
      setReceipt(null);
      await read.refetch();
    },
    settleAt: async (block: bigint) => {
      setReceipt({ scope, block });
      await read.refetch();
    },
  };
}

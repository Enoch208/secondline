"use client";

import { escrowV3Abi } from "@secondline/protocol";
import { useMemo } from "react";
import { erc20Abi, zeroAddress } from "viem";
import { useConnection, useReadContract, useReadContracts } from "wagmi";

import { tokenPinFor, type AssetInfo } from "./assets";
import { useEscrowCalls, useEscrowTarget } from "./escrow-context";
import { tokenOption, type TokenOption } from "./funding";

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

export function useAllowance(asset: AssetInfo) {
  const target = useEscrowTarget();
  const account = useConnection().address;
  const read = useReadContract({
    address: asset.address,
    abi: erc20Abi,
    chainId: target?.chain.id,
    functionName: "allowance",
    args: [account ?? zeroAddress, target?.address ?? zeroAddress],
    query: { enabled: !asset.native && account !== undefined && target !== null },
  });
  const value = read.data === undefined || read.isFetching || read.isError ? null : read.data;
  return { value, failed: read.isError && !read.isFetching, refetch: read.refetch };
}

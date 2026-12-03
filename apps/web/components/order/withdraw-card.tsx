"use client";

import { NATIVE_ASSET } from "@secondline/protocol";
import type { Address } from "viem";
import { useConnection } from "wagmi";

import { tokenPinFor } from "@/lib/assets";
import { useEscrowTarget } from "@/lib/escrow-context";

import { WithdrawRow } from "./withdraw-row";

export function WithdrawCard({ version }: { readonly version: string }) {
  const target = useEscrowTarget();
  const account = useConnection().address;
  if (target === null) return null;
  const token = target.version === "v3" ? tokenPinFor(target.chain)?.address : undefined;
  const assets: Address[] = token === undefined ? [NATIVE_ASSET] : [NATIVE_ASSET, token];
  return (
    <>
      {assets.map((asset) => (
        <WithdrawRow key={`${asset}:${account ?? ""}`} asset={asset} version={version} />
      ))}
    </>
  );
}

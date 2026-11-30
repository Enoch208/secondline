"use client";

import { escrowAbi } from "@secondline/protocol";
import type { Address } from "viem";
import { useConnection, useReadContract } from "wagmi";
import { simulateContract, writeContract } from "wagmi/actions";

import { amountText } from "@/components/orders/status";
import { Card, OrvButton } from "@/components/orv";
import { TxStatus } from "@/components/ui/tx-status";
import { checkedGas } from "@/lib/checked-gas";
import { escrow } from "@/lib/escrow";
import { useEscrowWrite } from "@/lib/use-escrow-write";

export function WithdrawCard({ asset, version }: { readonly asset: Address; readonly version: string }) {
  const connection = useConnection();
  const write = useEscrowWrite();
  const credit = useReadContract({
    address: escrow?.address,
    abi: escrowAbi,
    chainId: escrow?.chainId,
    functionName: "claimable",
    args: [asset, connection.address ?? "0x0000000000000000000000000000000000000000"],
    query: { enabled: escrow !== null && connection.address !== undefined },
    scopeKey: version,
  });
  if (connection.address === undefined || credit.data === undefined || credit.data === 0n) return null;
  return (
    <Card radius={12} className="flex flex-wrap items-center justify-between gap-3 bg-orv-inverse p-5 text-white">
      <div>
        <p className="t-label opacity-90">Ready to withdraw</p>
        <p className="tnum mt-1 text-[24px] font-medium tracking-[-0.04em]">{amountText(credit.data, asset)}</p>
        <p className="t-micro opacity-70">Across all your orders in this asset. Only your wallet can withdraw it.</p>
      </div>
      <div className="flex flex-col items-end gap-2">
        <OrvButton
          size="sm"
          pending={write.busy}
          onClick={() =>
            void write
              .run(async ({ config, call, account }) => {
                const { request } = await simulateContract(config, { ...call, account, functionName: "withdraw", args: [asset] });
                const gas = await checkedGas(config, request);
                return () => writeContract(config, { ...request, gas });
              })
              .then(() => credit.refetch())
          }
        >
          Withdraw
        </OrvButton>
        <TxStatus phase={write.phase} />
      </div>
    </Card>
  );
}

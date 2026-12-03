"use client";

import { useState } from "react";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain } from "wagmi";

import { Cancel01Icon, Icon, Link01Icon } from "@/components/icon";
import { OrvButton } from "@/components/orv";
import { shortHex } from "@/components/ui/mono";
import { deployments } from "@/lib/deployment";
import { qieFallbackConnectorId, qieWalletRdns } from "@/lib/wagmi";

function ConnectMenu({ onClose }: { readonly onClose: () => void }) {
  const connectors = useConnectors();
  const connect = useConnect();
  const discovered = connectors.some((connector) => connector.id === qieWalletRdns);
  const choices = connectors.filter((c) => !(discovered && c.id === qieFallbackConnectorId) && c.id !== "injected");
  return (
    <div className="absolute top-11 right-0 z-50 w-[288px] orv-sq orv-sq-12 border border-border bg-card p-2">
      <div className="flex items-center justify-between px-2 pt-1 pb-2">
        <p className="t-mono-eyebrow text-[11px] text-orv-ink-2">Choose a wallet</p>
        <button type="button" aria-label="Close" onClick={onClose} className="flex size-7 items-center justify-center rounded-md hover:bg-accent">
          <Icon icon={Cancel01Icon} size={14} />
        </button>
      </div>
      {choices.map((connector) => (
        <button
          key={connector.uid}
          type="button"
          onClick={() => connect.mutate({ connector, chainId: deployments.chain.id }, { onSuccess: onClose })}
          className="flex h-10 w-full items-center gap-3 rounded-lg px-2 text-left text-[13px] font-medium hover:bg-accent"
        >
          <Icon icon={Link01Icon} size={16} />
          {connector.name}
        </button>
      ))}
      {connect.error !== null ? (
        <p role="alert" className="px-2 pt-2 text-[12px] leading-[1.4] text-orv-danger">{connect.error.message.split("\n")[0]}</p>
      ) : null}
      <p className="px-2 pt-2 pb-1 text-[12px] leading-[1.4] text-orv-ink-2">
        No wallet listed? Install QIE Wallet or another EIP-1193 browser wallet, then reload.
      </p>
    </div>
  );
}

export function WalletButton() {
  const connection = useConnection();
  const disconnect = useDisconnect();
  const switchChain = useSwitchChain();
  const [open, setOpen] = useState(false);
  if (connection.status !== "connected") {
    return (
      <div className="relative">
        <OrvButton size="sm" onClick={() => setOpen(!open)} pending={connection.status === "connecting"}>
          Connect wallet
        </OrvButton>
        {open ? <ConnectMenu onClose={() => setOpen(false)} /> : null}
      </div>
    );
  }
  if (connection.chainId !== deployments.chain.id) {
    return (
      <OrvButton size="sm" onClick={() => switchChain.mutate({ chainId: deployments.chain.id })} pending={switchChain.isPending}>
        Switch to {deployments.chain.name}
      </OrvButton>
    );
  }
  return (
    <OrvButton size="sm" variant="secondary" title={`${connection.address} · disconnect`} onClick={() => disconnect.mutate({})}>
      <span aria-hidden className="size-1.5 rounded-full bg-orv-live" />
      <span className="font-mono text-[12px]">{shortHex(connection.address)}</span>
    </OrvButton>
  );
}

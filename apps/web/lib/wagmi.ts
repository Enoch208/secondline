import { localChain, qieMainnet, qieTestnet } from "@secondline/protocol";
import type { EIP1193Provider } from "viem";
import { createConfig, fallback, http, injected } from "wagmi";

function qieProvider(): EIP1193Provider | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as Window & { qie?: EIP1193Provider }).qie;
}

export const qieFallbackConnectorId = "qieWallet";
export const qieWalletRdns = "me.qiewallet";

export const wagmiConfig = createConfig({
  chains: [qieMainnet, qieTestnet, localChain],
  multiInjectedProviderDiscovery: true,
  connectors: [
    injected({
      target: () => ({ id: qieFallbackConnectorId, name: "QIE Wallet", provider: () => qieProvider() }),
      shimDisconnect: true,
    }),
    injected({ shimDisconnect: true }),
  ],
  transports: {
    [qieMainnet.id]: fallback(qieMainnet.rpcUrls.default.http.map((url) => http(url))),
    [qieTestnet.id]: fallback(qieTestnet.rpcUrls.default.http.map((url) => http(url))),
    [localChain.id]: http(localChain.rpcUrls.default.http[0]),
  },
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}

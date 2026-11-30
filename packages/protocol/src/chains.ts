import { defineChain, type Chain } from "viem";

export const qieMainnet = defineChain({
  id: 1990,
  name: "QIE Mainnet",
  nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 },
  rpcUrls: {
    default: {
      http: [
        "https://rpc1mainnet.qie.digital",
        "https://rpc2mainnet.qie.digital",
        "https://rpc3mainnet.qie.digital",
        "https://rpc4mainnet.qie.digital",
        "https://rpc5mainnet.qie.digital",
      ],
    },
  },
  blockExplorers: { default: { name: "QIE Explorer", url: "https://mainnet.qie.digital" } },
});

export const qieTestnet = defineChain({
  id: 1983,
  name: "QIE Testnet",
  nativeCurrency: { name: "Test QIE", symbol: "QIE", decimals: 18 },
  rpcUrls: {
    default: {
      http: [
        "https://rpc1testnet.qie.digital",
        "https://rpc2testnet.qie.digital",
        "https://rpc3testnet.qie.digital",
        "https://rpc4testnet.qie.digital",
        "https://rpc5testnet.qie.digital",
      ],
    },
  },
  blockExplorers: { default: { name: "QIE Testnet Explorer", url: "https://testnet.qie.digital" } },
  testnet: true,
});

export const localChain = defineChain({
  id: 31337,
  name: "Local Anvil",
  nativeCurrency: { name: "Local QIE", symbol: "QIE", decimals: 18 },
  rpcUrls: { default: { http: ["http://127.0.0.1:8545"] } },
  testnet: true,
});

export const supportedChains = [qieMainnet, qieTestnet, localChain] as const;

export type SupportedChain = (typeof supportedChains)[number];
export type SupportedChainId = SupportedChain["id"];

export function chainById(id: number): SupportedChain | undefined {
  return supportedChains.find((chain) => chain.id === id);
}

export function explorerTx(chain: Chain, hash: string): string | undefined {
  const base = chain.blockExplorers?.default.url;
  return base === undefined ? undefined : `${base}/tx/${hash}`;
}

export function explorerAddress(chain: Chain, address: string): string | undefined {
  const base = chain.blockExplorers?.default.url;
  return base === undefined ? undefined : `${base}/address/${address}`;
}

export interface ProofItem {
  title: string;
  statement: string;
  source: string;
}

export const PROOF: ProofItem[] = [
  {
    title: "Key-order independent",
    statement: "Terms, evidence and handoff packages are canonicalized with RFC 8785 before hashing, so the same content always commits to the same digest.",
    source: "packages/protocol/test/canonical.test.ts",
  },
  {
    title: "Bound to the chain",
    statement: "A quote signed for QIE Mainnet yields a different EIP-712 digest on QIE Testnet, so it cannot be replayed across chains.",
    source: "packages/protocol/test/typed-data.test.ts",
  },
  {
    title: "Bound to the revision",
    statement: "Any change to the order revision changes the digest, so a quote signed before another mutation is stale.",
    source: "packages/protocol/test/typed-data.test.ts",
  },
  {
    title: "Tampered quotes fail",
    statement: "Changing a signed quote's items breaks its items hash, and altering its revision recovers a different signer.",
    source: "packages/protocol/test/quote.test.ts",
  },
  {
    title: "No silent top-ups",
    statement: "Empty, unsorted, duplicate, zero-amount and increased items are refused before anything reaches a wallet.",
    source: "packages/protocol/test/typed-data.test.ts",
  },
  {
    title: "Tamper-evident handoffs",
    statement: "A handoff package keeps its commitment through a JSON round trip, and changing one character of scope changes it.",
    source: "packages/protocol/test/manifest.test.ts",
  },
];

export const PROOF_STATS = [
  { value: "33", label: "Protocol and app tests passing" },
  { value: "1990", label: "QIE Mainnet chain ID, checked over RPC" },
  { value: "85", label: "Contract tests passing, with fuzz and invariants" },
  { value: "0", label: "Protocol fee in the pilot" },
] as const;

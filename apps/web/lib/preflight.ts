export type PreflightFacts = {
  readonly chainId: number;
  readonly symbol: string;
  readonly decimals: number;
  readonly proxyImplementationSlotEmpty: boolean;
  readonly totalSupply: string;
  readonly transfer: { readonly units: string; readonly balanceAfter: string } | null;
};

export type PreflightCheck = { readonly label: string; readonly value: string; readonly ok: boolean | null };

export function preflightChecks(facts: PreflightFacts): PreflightCheck[] {
  const received = facts.transfer === null ? null : facts.transfer.balanceAfter === facts.transfer.units;
  return [
    { label: "Chain 1990", value: String(facts.chainId), ok: facts.chainId === 1990 },
    { label: "Symbol QUSDC", value: facts.symbol, ok: facts.symbol === "QUSDC" },
    { label: "6 decimals", value: String(facts.decimals), ok: facts.decimals === 6 },
    { label: "Proxy implementation slot empty", value: facts.proxyImplementationSlotEmpty ? "Empty" : "Set", ok: facts.proxyImplementationSlotEmpty },
    { label: "Total supply above zero", value: `${facts.totalSupply} units`, ok: /^\d+$/.test(facts.totalSupply) && BigInt(facts.totalSupply) > 0n },
    {
      label: "Test transfer received exactly",
      value: facts.transfer === null ? "Waiting for the test transfer" : `${facts.transfer.units} sent, balance after ${facts.transfer.balanceAfter}`,
      ok: received,
    },
  ];
}

export function preflightHolds(facts: PreflightFacts): boolean {
  return preflightChecks(facts).every((check) => check.ok === true);
}

export function shortfallFromBalances(escrowed: bigint, claimable: bigint, balance: bigint): bigint {
  const owed = escrowed + claimable;
  return owed > balance ? owed - balance : 0n;
}

export function firstLine(message: string): string {
  return message.split("\n")[0] ?? message;
}

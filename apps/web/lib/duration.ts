export function durationText(seconds: bigint | string | number): string {
  const total = BigInt(seconds);
  if (total % 3600n === 0n) return `${total / 3600n} h`;
  if (total % 60n === 0n) return `${total / 60n} min`;
  return `${total} s`;
}

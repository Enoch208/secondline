const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const PART = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatCents(cents: number): string {
  const sign = cents < 0 ? "−" : "";
  const abs = Math.abs(Math.trunc(cents));
  const dollars = Math.floor(abs / 100);
  const rest = abs % 100;
  const body = rest === 0 ? WHOLE.format(dollars) : PART.format(dollars + rest / 100);
  return `${sign}$${body}`;
}

export function formatRelativeDeadline(promisedAtIso: string, scenarioNowIso: string): string {
  const hours = Math.round((Date.parse(promisedAtIso) - Date.parse(scenarioNowIso)) / 3_600_000);
  if (hours < 0) return `${Math.abs(hours)}h overdue`;
  if (hours < 72) return `in ${hours}h`;
  return `in ${Math.round(hours / 24)}d`;
}

const MAX_BUDGET_CENTS = 100_000_000;

export function parseDollars(input: string): number | null {
  const clean = input.trim().replace(/^\$/, "").replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  const cents = Math.round(Number(clean) * 100);
  return Number.isSafeInteger(cents) && cents <= MAX_BUDGET_CENTS ? cents : null;
}

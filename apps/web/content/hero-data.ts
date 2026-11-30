export type ViewId = "before" | "handoff" | "submitted";
export type MilestoneState = "Settled" | "Open" | "Reassigned" | "Submitted";
export type ProviderId = "A" | "B";

export type PreviewMilestone = {
  readonly id: string;
  readonly title: string;
  readonly assignee: ProviderId;
  readonly amount: number;
  readonly original: number;
  readonly due: string;
  readonly state: MilestoneState;
};

export const ORDER = { id: 12, funded: 100, symbol: "QIE" } as const;

export const VIEWS: readonly ViewId[] = ["before", "handoff", "submitted"];

export const VIEW_LABEL: Readonly<Record<ViewId, string>> = {
  before: "Before",
  handoff: "Handoff",
  submitted: "Submitted",
};

export const VIEW_REVISION: Readonly<Record<ViewId, number>> = { before: 2, handoff: 3, submitted: 4 };

export const TIMELINE = ["Created", "Accepted", "M1 settled", "Handoff", "M2 submitted"] as const;

const BEFORE: readonly PreviewMilestone[] = [
  { id: "M1", title: "Design system", assignee: "A", amount: 25, original: 25, due: "Dec 4 · 18:00", state: "Settled" },
  { id: "M2", title: "Checkout flow", assignee: "A", amount: 35, original: 35, due: "Dec 9 · 18:00", state: "Open" },
  { id: "M3", title: "Payments integration", assignee: "A", amount: 25, original: 25, due: "Dec 12 · 18:00", state: "Open" },
  { id: "M4", title: "QA and launch", assignee: "A", amount: 15, original: 15, due: "Dec 16 · 18:00", state: "Open" },
];

const MOVED: Readonly<Record<string, number>> = { M2: 30, M3: 20 };

function handoff(): PreviewMilestone[] {
  return BEFORE.map((m) => {
    const next = MOVED[m.id];
    return next === undefined ? m : { ...m, assignee: "B", amount: next, state: "Reassigned" };
  });
}

export function milestones(view: ViewId): readonly PreviewMilestone[] {
  if (view === "before") return BEFORE;
  if (view === "handoff") return handoff();
  return handoff().map((m) => (m.id === "M2" ? { ...m, state: "Submitted" } : m));
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

export function totals(view: ViewId) {
  const rows = milestones(view);
  const credited = (who: ProviderId) => sum(rows.filter((m) => m.state === "Settled" && m.assignee === who).map((m) => m.amount));
  const customer = sum(rows.map((m) => m.original - m.amount));
  const providerA = credited("A");
  const providerB = credited("B");
  return { funded: ORDER.funded, providerA, providerB, customer, escrow: ORDER.funded - providerA - providerB - customer };
}

type Point = [revision: number, value: number];

export function escrowSeries(view: ViewId) {
  const rev = VIEW_REVISION[view];
  const before = totals("before").escrow;
  const actualAt = (r: number) => (r < 2 ? ORDER.funded : r === 2 ? before : r === 3 ? totals("handoff").escrow : totals("submitted").escrow);
  const baselineAt = (r: number) => (r < 2 ? ORDER.funded : before);
  const revisions = Array.from({ length: TIMELINE.length }, (_, r) => r);
  const actual: Point[] = revisions.filter((r) => r <= rev).map((r) => [r, actualAt(r)]);
  const baseline: Point[] = revisions.map((r) => [r, baselineAt(r)]);
  return { actual, baseline, maxRevision: TIMELINE.length - 1 };
}

export function holderSplit(view: ViewId) {
  const t = totals(view);
  const rows = [
    { name: "In escrow", value: t.escrow },
    { name: "Provider A", value: t.providerA },
    { name: "Provider B", value: t.providerB },
    { name: "Customer credit", value: t.customer },
  ]
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  const total = sum(rows.map((r) => r.value));
  const raw = rows.map((r) => (r.value / total) * 100);
  const floors = raw.map(Math.floor);
  let left = 100 - sum(floors);
  const order = raw.map((v, i) => [v - (floors[i] ?? 0), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (left <= 0) break;
    floors[i] = (floors[i] ?? 0) + 1;
    left -= 1;
  }
  return rows.map((r, i) => ({ ...r, pct: floors[i] ?? 0 }));
}

export function providers(view: ViewId) {
  const rows = milestones(view);
  return (["A", "B"] as const)
    .map((name) => ({
      name,
      assigned: sum(rows.filter((m) => m.assignee === name).map((m) => m.amount)),
      earned: sum(rows.filter((m) => m.assignee === name && m.state === "Settled").map((m) => m.amount)),
    }))
    .filter((p) => p.assigned > 0);
}

export function qie(value: number): string {
  return `${value} ${ORDER.symbol}`;
}

import {
  Add01Icon,
  Alert02Icon,
  DashboardSquare01Icon,
  GitForkIcon,
  Icon,
  Invoice01Icon,
  SecurityCheckIcon,
  Tick02Icon,
} from "@/components/icon";
import { Chip } from "@/components/orv";
import type { AtmosphereId } from "@/content/images";
import { milestones, qie, totals } from "@/content/hero-data";
import { cn } from "@/lib/utils";

export type Tab = {
  id: string;
  label: string;
  href: string;
  icon: Parameters<typeof Icon>[0]["icon"];
  image: AtmosphereId;
  body: string;
  checks: [string, string, string];
  Inset: () => React.JSX.Element;
  badge: { kicker: string; value: string; sub: string };
};

function Mini({ title, chip, children }: { title: string; chip?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="w-full overflow-hidden orv-sq orv-sq-18 bg-card text-card-foreground ring-1 ring-black/[0.04] dark:ring-white/[0.06]">
      <div className="flex h-9 items-center gap-2.5 px-3.5">
        <span aria-hidden className="flex gap-1">
          <span className="size-2 rounded-full bg-[#FF5F57]" />
          <span className="size-2 rounded-full bg-[#FEBC2E]" />
          <span className="size-2 rounded-full bg-[#28C840]" />
        </span>
        <span className="text-[11px] font-medium">{title}</span>
        <span className="ml-auto">{chip}</span>
      </div>
      <div className="flex flex-col gap-1.5 px-2.5 pb-2.5">{children}</div>
    </div>
  );
}

function Row({ children, className }: { children: React.ReactNode; className?: string | undefined }) {
  return <div className={cn("flex items-center gap-2 rounded-[10px] bg-background px-2.5 py-2 text-[11px]", className)}>{children}</div>;
}

const before = milestones("before");
const after = milestones("handoff");
const moved = totals("handoff");

export const TABS: Tab[] = [
  {
    id: "orders",
    label: "Orders",
    href: "/orders",
    icon: DashboardSquare01Icon,
    image: "panel-recovery-room",
    body: "Every order where your wallet is the customer, the original provider or a replacement, read from contract events.",
    checks: ["History rebuilt from on-chain events", "Current state read from the contract", "Open any order by its ID"],
    badge: { kicker: "Order #12", value: qie(moved.funded), sub: "funded · illustrative" },
    Inset: () => (
      <Mini title="SECONDLINE · Orders" chip={<Chip tone="warning" dot className="h-5 text-[9px]">Illustrative</Chip>}>
        <div className="grid grid-cols-2 gap-1.5">
          <div className="rounded-[10px] bg-primary p-2.5 text-primary-foreground">
            <p className="text-[10px] opacity-90">Funded</p>
            <p className="tnum text-[20px] font-medium tracking-[-0.04em]">{qie(moved.funded)}</p>
          </div>
          <div className="rounded-[10px] bg-background p-2.5">
            <p className="text-[10px]">In escrow</p>
            <p className="tnum text-[20px] font-medium tracking-[-0.04em]">{qie(moved.escrow)}</p>
          </div>
        </div>
        {after.map((m) => (
          <Row key={m.id}>
            <span className={cn("size-1.5 rounded-full", m.state === "Settled" ? "bg-orv-live" : "bg-orv-warning")} aria-hidden />
            <span className="font-medium">{m.id}</span>
            <span className="text-orv-ink-2">{m.state.toLowerCase()} · Provider {m.assignee}</span>
            <span className="tnum ml-auto font-mono text-[10px]">{qie(m.amount)}</span>
          </Row>
        ))}
      </Mini>
    ),
  },
  {
    id: "new",
    label: "New order",
    href: "/orders/new",
    icon: Add01Icon,
    image: "panel-decision-canvas",
    body: "Name the provider and an independent resolver, price each milestone, then fund the exact total from your own wallet.",
    checks: ["Scope committed, never published", "Up to 16 milestones per order", "Pilot terms shown before you sign"],
    badge: { kicker: "Deposit", value: qie(moved.funded), sub: "exact sum of 4 milestones" },
    Inset: () => (
      <Mini title="New order" chip={<Chip tone="info" className="h-5 text-[9px]">Step 2 of 3</Chip>}>
        {before.map((m, i) => (
          <Row key={m.id} className={i < 3 ? "ring-1 ring-inset ring-primary/40" : undefined}>
            <span className={cn("grid size-3.5 place-items-center rounded-[4px] border", i < 3 ? "border-primary bg-primary text-primary-foreground" : "border-border")} aria-hidden>
              {i < 3 ? <Icon icon={Tick02Icon} size={12} /> : null}
            </span>
            <span className="font-mono text-[10px]">{m.id}</span>
            <span className="truncate text-orv-ink-2">{m.title}</span>
            <span className="ml-auto">
              <Chip tone={i < 3 ? "info" : "neutral"} className="h-5 text-[9px]">
                {i < 3 ? qie(m.amount) : "Pricing"}
              </Chip>
            </span>
          </Row>
        ))}
      </Mini>
    ),
  },
  {
    id: "detail",
    label: "Order detail",
    href: "/orders",
    icon: Invoice01Icon,
    image: "panel-forked-futures",
    body: "One stable order ID with each milestone's assignee, amount, deadline and evidence commitment, and only the actions your wallet can take.",
    checks: ["Actions shown only to the right wallet", "Pending, confirmed and reverted kept apart", "An explorer link for every transaction"],
    badge: { kicker: "Revision", value: "3", sub: "order #12 · same ID since funding" },
    Inset: () => (
      <Mini title="Order #12" chip={<Chip tone="info" className="h-5 text-[9px]">Rev 3</Chip>}>
        {after.map((m) => (
          <Row key={m.id} className={m.id === "M2" ? "bg-orv-inverse text-white" : undefined}>
            <span className="w-24 font-medium">
              {m.id} · {m.state}
            </span>
            <span className={cn("tnum font-mono text-[10px]", m.id === "M2" ? "text-white/70" : "text-orv-ink-2")}>Provider {m.assignee}</span>
            <span className="tnum ml-auto font-medium">{qie(m.amount)}</span>
          </Row>
        ))}
      </Mini>
    ),
  },
  {
    id: "handoff",
    label: "Handoff",
    href: "/orders",
    icon: GitForkIcon,
    image: "panel-approval",
    body: "Pick the unfinished milestones, export the handoff package, import the replacement's signed quote and compare budgets before you execute.",
    checks: ["Package hash verified locally", "Quote bound to revision and expiry", "Savings credited to the customer"],
    badge: { kicker: "Customer credit", value: qie(moved.customer), sub: "M2 35→30 · M3 25→20" },
    Inset: () => (
      <Mini title="Execute handoff" chip={<Chip tone="warning" className="h-5 text-[9px]">Customer only</Chip>}>
        <Row className="flex-col items-start gap-1">
          <span className="font-mono text-[9px] uppercase text-orv-ink-2">Quote · Provider B · rev 2</span>
          <span className="tnum text-[13px] font-medium">M2 35 → 30 · M3 25 → 20 · {qie(moved.customer)} back</span>
        </Row>
        <p className="px-1 text-[10px] leading-snug text-orv-ink-2">Moves 2 milestones to Provider B. M1's settlement and the order ID stay unchanged.</p>
        <div className="rounded-full bg-primary py-2 text-center text-[11px] font-medium text-primary-foreground">Execute this exact quote</div>
      </Mini>
    ),
  },
  {
    id: "dispute",
    label: "Dispute",
    href: "/orders",
    icon: Alert02Icon,
    image: "panel-report",
    body: "A submitted milestone the customer contests stays frozen until the named resolver splits it, or both sides sign a settlement.",
    checks: ["Disputes only inside the review window", "Split bounded by the milestone amount", "The resolver can't touch other funds"],
    badge: { kicker: "Disputed", value: "1 milestone", sub: "frozen until resolved" },
    Inset: () => (
      <Mini title="Dispute · M2" chip={<Chip tone="danger" dot className="h-5 text-[9px]">Frozen</Chip>}>
        {[
          ["Milestone", `M2 · ${qie(30)}`],
          ["Opened", "Inside the 48h review"],
          ["Decided by", "Named resolver"],
          ["Or", "Mutual signed split"],
        ].map(([k, v]) => (
          <Row key={k}>
            <span className="text-orv-ink-2">{k}</span>
            <span className="tnum ml-auto font-medium">{v}</span>
          </Row>
        ))}
      </Mini>
    ),
  },
  {
    id: "proof",
    label: "Proof",
    href: "/proof",
    icon: SecurityCheckIcon,
    image: "panel-agent",
    body: "The contract, its deployment record and the tests behind every claim, with the limits stated plainly.",
    checks: ["Explorer links for real transactions", "Demo data kept apart from pilots", "Limits listed, not buried"],
    badge: { kicker: "Protocol tests", value: "11", sub: "passing · packages/protocol" },
    Inset: () => (
      <Mini title="Proof" chip={<Chip tone="success" dot className="h-5 text-[9px]">Sourced</Chip>}>
        <div className="ml-auto max-w-[80%] orv-sq orv-sq-12 rounded-br-[4px] bg-primary px-2.5 py-1.5 text-[11px] text-primary-foreground">Can a quote be replayed on testnet?</div>
        <div className="max-w-[92%] orv-sq orv-sq-12 rounded-bl-[4px] bg-background px-2.5 py-1.5 text-[11px] leading-snug">
          No. The EIP-712 domain binds chain 1990 and the contract address, so the same quote has a different digest on 1983.
        </div>
      </Mini>
    ),
  },
];

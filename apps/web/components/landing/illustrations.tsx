import { Chip } from "@/components/orv";
import { Icon, StopCircleIcon, Tick02Icon } from "@/components/icon";
import { milestones, qie, totals } from "@/content/hero-data";
import { cn } from "@/lib/utils";

function Rings({ className }: { className?: string }) {
  return (
    <svg aria-hidden className={cn("pointer-events-none absolute inset-0 h-full w-full text-foreground", className)} preserveAspectRatio="xMidYMid slice" viewBox="0 0 400 250">
      {[60, 110, 160, 210, 260].map((r) => (
        <circle key={r} cx="200" cy="250" r={r} fill="none" stroke="currentColor" strokeOpacity="0.06" />
      ))}
    </svg>
  );
}

function Frame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div aria-hidden className={cn("relative flex h-full w-full items-center justify-center overflow-hidden", className)}>
      <Rings />
      {children}
    </div>
  );
}

function Mark({ children }: { children: React.ReactNode }) {
  return <mark className="rounded-[4px] bg-orv-info-bg px-0.5 text-foreground">{children}</mark>;
}

export function FundsExact() {
  const rows = milestones("before");
  return (
    <Frame>
      <div className="relative w-[78%] max-w-[360px] orv-sq orv-sq-12 bg-background p-4 text-left">
        <p className="font-mono text-[10px] uppercase tracking-[0.01em] text-orv-ink-2">createOrder · native QIE</p>
        <p className="mt-2 text-[13px] leading-[1.5] text-orv-ink-2">
          {rows.map((m, i) => (
            <span key={m.id}>
              {i > 0 ? " + " : null}
              <Mark>{m.amount}</Mark>
            </span>
          ))}{" "}
          = msg.value <Mark>{qie(totals("before").funded)}</Mark>. Any other amount reverts before a single unit is held.
        </p>
        <Chip tone="success" variant="floating" rotate={-6} className="absolute -right-6 -top-4" icon={<Icon icon={Tick02Icon} size={14} />}>
          Exact deposit
        </Chip>
        <Chip tone="warning" variant="floating" rotate={5} className="absolute -bottom-4 -left-5">
          Scope · committed, kept private
        </Chip>
      </div>
    </Frame>
  );
}

export function SettlesOnce() {
  const t = totals("before");
  return (
    <Frame>
      <div className="relative flex w-[80%] max-w-[380px] flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <div className="orv-sq orv-sq-12 bg-primary p-3 text-primary-foreground">
            <p className="text-[11px] font-medium opacity-90">M1 credited to A</p>
            <p className="tnum mt-1 text-[24px] font-medium leading-none tracking-[-0.04em]">{qie(t.providerA)}</p>
          </div>
          <div className="orv-sq orv-sq-12 bg-background p-3">
            <p className="text-[11px] font-medium">Review window</p>
            <p className="tnum mt-1 text-[24px] font-medium leading-none tracking-[-0.04em]">48h</p>
          </div>
        </div>
        <div className="flex gap-2 orv-sq orv-sq-12 bg-background p-3">
          {["Submitted", "Approved", "Credited"].map((step, g) => (
            <div key={step} className="flex flex-1 flex-col gap-1.5">
              <div className="flex h-5 items-end gap-[2px]">
                {Array.from({ length: 6 }, (_, i) => (
                  <span key={i} className="h-full flex-1 rounded-full bg-primary" style={{ opacity: 1 - g * 0.28 }} />
                ))}
              </div>
              <span className="font-mono text-[9px] uppercase text-orv-ink-2">{step}</span>
            </div>
          ))}
        </div>
        <Chip tone="success" variant="floating" rotate={-5} className="absolute -right-5 -top-5" icon={<Icon icon={Tick02Icon} size={14} />}>
          Never pays twice
        </Chip>
      </div>
    </Frame>
  );
}

export function SignedHandoff() {
  const signers = [
    { who: "Replacement B", state: "Signed", height: 100 },
    { who: "Outgoing A", state: "Co-signed", height: 100 },
    { who: "Customer", state: "Executes", height: 64 },
  ];
  return (
    <Frame>
      <div className="relative flex w-[76%] items-end justify-center gap-2 pt-6">
        {signers.map((s) => (
          <div key={s.who} className="flex flex-1 flex-col items-center gap-1.5">
            <span className="text-[12px] font-medium">{s.state}</span>
            <div className="flex h-[88px] w-full items-end rounded-[10px] bg-background p-1">
              <div className="w-full rounded-[7px] bg-primary/80" style={{ height: `${s.height}%` }} />
            </div>
            <span className="text-center text-[10px] leading-tight text-orv-ink-2">
              {s.who}
              <br />
              <span className="tnum font-mono">same digest</span>
            </span>
          </div>
        ))}
        <Chip tone="info" variant="floating" rotate={6} className="absolute -top-3 right-0">
          EIP-712 · rev 2
        </Chip>
      </div>
    </Frame>
  );
}

export function MovesAtomically() {
  return (
    <Frame>
      <div className="relative flex w-[80%] flex-col gap-2 text-left">
        <div className="ml-auto max-w-[85%] rounded-[14px] rounded-br-[4px] bg-primary px-3 py-2 text-[12px] leading-snug text-primary-foreground">
          Move M2 and M3 to Provider B.
        </div>
        <div className="max-w-[92%] rounded-[14px] rounded-bl-[4px] bg-background px-3 py-2 text-[12px] leading-snug">
          Both milestones reassigned, {qie(totals("handoff").customer)} credited to you. Revision 2 → 3, order #12 unchanged.
          <span className="mt-1.5 block font-mono text-[10px] text-orv-ink-2">tx · migrate(offer, items, sigs)</span>
        </div>
        <Chip tone="success" variant="floating" rotate={-6} className="absolute -left-4 -top-6">
          All or nothing
        </Chip>
      </div>
    </Frame>
  );
}

export function StaysPut() {
  return (
    <Frame>
      <div className="relative flex w-[80%] flex-col gap-2 text-left">
        <div className="flex items-center justify-between orv-sq orv-sq-12 bg-background px-3 py-2.5">
          <span className="text-[12px] font-medium">M2 · Checkout flow</span>
          <span className="tnum font-mono text-[11px]">
            <s className="text-orv-ink-2">Open</s> → <span className="text-orv-warning-ink">Submitted</span>
          </span>
        </div>
        <div className="flex items-center gap-2 orv-sq orv-sq-12 bg-orv-danger-bg px-3 py-2.5 text-orv-danger">
          <Icon icon={StopCircleIcon} size={16} />
          <span className="text-[12px] font-medium">Migration refused · nothing moved</span>
        </div>
        <p className="px-1 font-mono text-[9px] uppercase text-orv-ink-2">Delivered work: approve, dispute or auto-claim</p>
        <Chip tone="warning" variant="floating" rotate={6} className="absolute -right-4 -top-6">
          Resolver only
        </Chip>
      </div>
    </Frame>
  );
}

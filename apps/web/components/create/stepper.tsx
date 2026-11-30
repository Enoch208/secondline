export const STEPS = ["Participants", "Milestones", "Review and fund"] as const;

export function Stepper({ step, onStep, reachable }: {
  readonly step: number;
  readonly onStep: (next: number) => void;
  readonly reachable: number;
}) {
  return (
    <div role="group" aria-label="Order steps" className="flex w-fit rounded-lg border border-border p-0.5">
      {STEPS.map((label, index) => (
        <button
          key={label}
          type="button"
          aria-pressed={index === step}
          disabled={index > reachable}
          onClick={() => onStep(index)}
          className="h-7 cursor-pointer rounded-md px-2.5 text-[12px] font-medium text-orv-ink-2 aria-pressed:cursor-default aria-pressed:bg-orv-ink-4 aria-pressed:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="tnum mr-1.5 font-mono text-[11px]">{index + 1}</span>
          {label}
        </button>
      ))}
    </div>
  );
}

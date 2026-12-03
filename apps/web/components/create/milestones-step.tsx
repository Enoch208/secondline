import { MAX_MILESTONES } from "@secondline/protocol";

import { Add01Icon, Cancel01Icon, Icon } from "@/components/icon";
import { OrvButton } from "@/components/orv";
import { Field, TextArea, TextInput } from "@/components/ui/field";

import { newMilestone, type Draft, type Errors, type MilestoneDraft } from "./draft";

function MilestoneEditor({ index, milestone, errors, symbol, onChange, onRemove }: {
  readonly index: number;
  readonly milestone: MilestoneDraft;
  readonly errors: Errors;
  readonly symbol: string;
  readonly onChange: (next: Partial<MilestoneDraft>) => void;
  readonly onRemove: (() => void) | null;
}) {
  const key = (field: string) => errors[`m${index}.${field}`];
  return (
    <div className="flex flex-col gap-3 orv-sq orv-sq-12 bg-background p-4">
      <div className="flex items-center justify-between">
        <span className="t-mono-eyebrow text-[11px] text-orv-ink-2">M{index + 1}</span>
        {onRemove === null ? null : (
          <button type="button" onClick={onRemove} aria-label={`Remove M${index + 1}`} className="flex size-7 items-center justify-center rounded-md text-orv-ink-2 hover:bg-orv-ink-4 hover:text-foreground">
            <Icon icon={Cancel01Icon} size={14} />
          </button>
        )}
      </div>
      <Field label="Title" error={key("title")}>
        <TextInput value={milestone.title} maxLength={120} onChange={(e) => onChange({ title: e.target.value })} invalid={key("title") !== undefined} />
      </Field>
      <Field label="Scope" error={key("scope")} hint="Committed on chain as a salted hash. The text stays in the private terms package.">
        <TextArea value={milestone.scope} maxLength={4000} onChange={(e) => onChange({ scope: e.target.value })} invalid={key("scope") !== undefined} />
      </Field>
      <div className="grid grid-cols-2 gap-3 max-[809.98px]:grid-cols-1">
        <Field label={`Amount (${symbol})`} error={key("amount")}>
          <TextInput value={milestone.amount} inputMode="decimal" placeholder="0.0" onChange={(e) => onChange({ amount: e.target.value })} invalid={key("amount") !== undefined} className="tnum font-mono" />
        </Field>
        <Field label="Due" error={key("due")}>
          <TextInput type="datetime-local" value={milestone.due} onChange={(e) => onChange({ due: e.target.value })} invalid={key("due") !== undefined} />
        </Field>
      </div>
    </div>
  );
}

export function MilestonesStep({ draft, errors, symbol, onChange }: {
  readonly draft: Draft;
  readonly errors: Errors;
  readonly symbol: string;
  readonly onChange: (next: Partial<Draft>) => void;
}) {
  const update = (index: number, next: Partial<MilestoneDraft>) =>
    onChange({ milestones: draft.milestones.map((m, i) => (i === index ? { ...m, ...next } : m)) });
  return (
    <div className="flex flex-col gap-3">
      {draft.milestones.map((milestone, index) => (
        <MilestoneEditor
          key={milestone.key}
          index={index}
          milestone={milestone}
          errors={errors}
          symbol={symbol}
          onChange={(next) => update(index, next)}
          onRemove={draft.milestones.length > 1 ? () => onChange({ milestones: draft.milestones.filter((_, i) => i !== index) }) : null}
        />
      ))}
      <div className="flex items-center justify-between gap-3">
        <OrvButton size="sm" variant="secondary" disabled={draft.milestones.length >= MAX_MILESTONES} onClick={() => onChange({ milestones: [...draft.milestones, newMilestone(7 * (draft.milestones.length + 1))] })}>
          <Icon icon={Add01Icon} size={14} />
          Add milestone
        </OrvButton>
        <span className="tnum t-micro text-orv-ink-2">{draft.milestones.length} of {MAX_MILESTONES}</span>
      </div>
      {errors.milestones === undefined ? null : <p role="alert" className="text-[13px] text-orv-danger">{errors.milestones}</p>}
      {errors.total === undefined ? null : <p role="alert" className="text-[13px] text-orv-danger">{errors.total}</p>}
    </div>
  );
}

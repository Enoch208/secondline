import { CopyHex } from "@/components/ui/mono";
import { Field, TextArea, TextInput } from "@/components/ui/field";

import type { Draft, Errors } from "./draft";
import { NameLookup } from "./name-lookup";

export function ParticipantsStep({ draft, errors, customer, onChange }: {
  readonly draft: Draft;
  readonly errors: Errors;
  readonly customer: string | undefined;
  readonly onChange: (next: Partial<Draft>) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="t-label">Customer</span>
        {customer === undefined ? (
          <p className="t-micro text-orv-warning-ink">Connect the wallet that will fund this order.</p>
        ) : (
          <CopyHex value={customer} label="customer address" />
        )}
      </div>
      <Field label="Provider address" error={errors.provider} hint="The provider reviews the private scope and must accept on chain before work starts.">
        <TextInput value={draft.provider} onChange={(e) => onChange({ provider: e.target.value.trim() })} placeholder="0x… or name.qie" invalid={errors.provider !== undefined} className="font-mono" spellCheck={false} />
      </Field>
      <NameLookup value={draft.provider} onUse={(address) => onChange({ provider: address })} />
      <Field label="Resolver address" error={errors.resolver} hint="An independent, reachable person who can only split a disputed milestone. Never the customer or provider.">
        <TextInput value={draft.resolver} onChange={(e) => onChange({ resolver: e.target.value.trim() })} placeholder="0x… or name.qie" invalid={errors.resolver !== undefined} className="font-mono" spellCheck={false} />
      </Field>
      <NameLookup value={draft.resolver} onUse={(address) => onChange({ resolver: address })} />
      <Field label="Acceptance deadline" error={errors.acceptBy} hint="Until the provider accepts, you can cancel and recover the full deposit.">
        <TextInput type="datetime-local" value={draft.acceptBy} onChange={(e) => onChange({ acceptBy: e.target.value })} invalid={errors.acceptBy !== undefined} />
      </Field>
      <Field label="Notes for the terms package" hint="Optional. Kept in the private terms file you share with the provider, never on chain.">
        <TextArea value={draft.notes} onChange={(e) => onChange({ notes: e.target.value })} maxLength={4000} />
      </Field>
    </div>
  );
}

import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

const control =
  "w-full rounded-[10px] border border-border bg-background px-3 text-[14px] leading-[1.55] text-foreground outline-none placeholder:text-orv-ink-2/70 focus:border-primary aria-[invalid=true]:border-orv-danger";

export function Field({ label, hint, error, children }: {
  readonly label: string;
  readonly hint?: ReactNode;
  readonly error?: string | undefined;
  readonly children: ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="t-label">{label}</span>
      {children}
      {error !== undefined ? (
        <span className="t-micro text-orv-danger">{error}</span>
      ) : hint !== undefined ? (
        <span className="t-micro text-orv-ink-2">{hint}</span>
      ) : null}
    </label>
  );
}

export function TextInput({ invalid, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { readonly invalid?: boolean }) {
  return <input {...rest} aria-invalid={invalid === true} className={cn(control, "h-10", className)} />;
}

export function TextArea({ invalid, className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { readonly invalid?: boolean }) {
  return <textarea {...rest} aria-invalid={invalid === true} className={cn(control, "min-h-24 py-2.5 leading-[1.5]", className)} />;
}

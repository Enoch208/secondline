"use client";

import { useState } from "react";

export function shortHex(value: string, head = 6, tail = 4): string {
  return value.length <= head + tail + 2 ? value : `${value.slice(0, head)}…${value.slice(-tail)}`;
}

export function CopyHex({ value, label }: { readonly value: string; readonly label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title={value}
      aria-label={`Copy ${label ?? value}`}
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1_200);
        });
      }}
      className="inline-flex items-center gap-1.5 rounded-md font-mono text-[12px] text-orv-ink-2 hover:text-foreground"
    >
      {shortHex(value)}
      <span className="t-mono-eyebrow text-[10px] text-orv-ink-3">{copied ? "copied" : "copy"}</span>
    </button>
  );
}

"use client";

import { useEffect, useState } from "react";

import type { AnyQuote } from "./any-quote";

export type SignatureCheck = (q: AnyQuote) => Promise<readonly string[]>;

export type SignatureState = { readonly pending: boolean; readonly problems: readonly string[] };

type Checked = { readonly quote: AnyQuote; readonly problems: readonly string[] };

export function useSignatureProblems(quote: AnyQuote | null, check: SignatureCheck): SignatureState {
  const [checked, setChecked] = useState<Checked | null>(null);
  useEffect(() => {
    if (quote === null) return;
    let current = true;
    void check(quote).then((problems) => {
      if (current) setChecked({ quote, problems });
    });
    return () => {
      current = false;
    };
  }, [quote, check]);
  if (quote === null) return { pending: false, problems: [] };
  if (checked === null || checked.quote !== quote) return { pending: true, problems: [] };
  return { pending: false, problems: checked.problems };
}

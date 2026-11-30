"use client";

import { useState } from "react";

import { Field } from "@/components/ui/field";

export function JsonImport<T>({ label, hint, parse, onParsed }: {
  readonly label: string;
  readonly hint: string;
  readonly parse: (text: string) => T;
  readonly onParsed: (value: T, text: string) => void;
}) {
  const [error, setError] = useState<string | undefined>(undefined);
  return (
    <Field label={label} hint={hint} error={error}>
      <input
        type="file"
        accept="application/json,.json"
        className="text-[13px]"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file === undefined) return;
          void file.text().then((text) => {
            try {
              onParsed(parse(text), text);
              setError(undefined);
            } catch (failure) {
              setError(failure instanceof Error ? failure.message.slice(0, 240) : "This file is not valid.");
            }
          });
        }}
      />
    </Field>
  );
}

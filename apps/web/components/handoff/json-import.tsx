"use client";

import { useRef, useState } from "react";

import { Field } from "@/components/ui/field";

export function JsonImport<T>({ label, hint, parse, onChange }: {
  readonly label: string;
  readonly hint: string;
  readonly parse: (text: string) => T;
  readonly onChange: (value: T | null) => void;
}) {
  const [error, setError] = useState<string | undefined>(undefined);
  const latest = useRef(0);
  return (
    <Field label={label} hint={hint} error={error}>
      <input
        type="file"
        accept="application/json,.json"
        className="text-[13px]"
        onChange={(event) => {
          const pick = ++latest.current;
          onChange(null);
          setError(undefined);
          const file = event.target.files?.[0];
          if (file === undefined) return;
          void file.text().then(
            (text) => {
              if (pick !== latest.current) return;
              try {
                onChange(parse(text));
              } catch (failure) {
                setError(failure instanceof Error ? failure.message.slice(0, 240) : "This file is not valid.");
              }
            },
            () => {
              if (pick === latest.current) setError("This file could not be read.");
            },
          );
        }}
      />
    </Field>
  );
}

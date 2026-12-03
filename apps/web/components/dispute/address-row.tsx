import { Fragment } from "react";
import type { Address } from "viem";

import { QieName } from "@/components/ui/qie-name";

export type AddressLine = { readonly label: string; readonly address: Address };

export function AddressRows({ rows }: { readonly rows: readonly AddressLine[] }) {
  return (
    <dl className="grid grid-cols-[minmax(120px,auto)_1fr] gap-x-3 gap-y-1.5 text-[13px] max-[809.98px]:grid-cols-1">
      {rows.map((row) => (
        <Fragment key={row.label}>
          <dt className="text-orv-ink-2">{row.label}</dt>
          <dd className="flex flex-wrap items-center gap-1.5 break-all font-mono text-[12px]">{row.address}<QieName address={row.address} /></dd>
        </Fragment>
      ))}
    </dl>
  );
}

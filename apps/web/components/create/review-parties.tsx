import type { Address } from "viem";

import { QieName } from "@/components/ui/qie-name";

function Party({ role, address }: { readonly role: string; readonly address: Address }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="t-label">{role}</dt>
      <dd className="flex flex-wrap items-center gap-2">
        <span className="break-all font-mono text-[12px]">{address}</span>
        <QieName address={address} />
      </dd>
    </div>
  );
}

export function ReviewParties({ provider, resolver }: { readonly provider: Address; readonly resolver: Address }) {
  return (
    <dl aria-label="Who you are signing with" className="grid grid-cols-2 gap-3 max-[809.98px]:grid-cols-1">
      <Party role="Provider" address={provider} />
      <Party role="Resolver" address={resolver} />
    </dl>
  );
}

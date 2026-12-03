"use client";

import { settlementV3Signer, type SignedSettlementV3 } from "@secondline/protocol";
import { useEffect, useState } from "react";
import type { Address } from "viem";

export type SettlementSigner = { readonly pending: boolean; readonly signer: Address | null };

type Recovered = { readonly signed: SignedSettlementV3; readonly signer: Address | null };

export function useSettlementSigner(signed: SignedSettlementV3 | null): SettlementSigner {
  const [recovered, setRecovered] = useState<Recovered | null>(null);
  useEffect(() => {
    if (signed === null) return;
    let current = true;
    void settlementV3Signer(signed).then(
      (signer) => {
        if (current) setRecovered({ signed, signer });
      },
      () => {
        if (current) setRecovered({ signed, signer: null });
      },
    );
    return () => {
      current = false;
    };
  }, [signed]);
  if (signed === null) return { pending: false, signer: null };
  if (recovered === null || recovered.signed !== signed) return { pending: true, signer: null };
  return { pending: false, signer: recovered.signer };
}

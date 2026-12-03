import type { ReactNode } from "react";

import { EscrowProvider } from "@/lib/escrow-context";

export default function OrderLayout({ children }: { readonly children: ReactNode }) {
  return <EscrowProvider version="v2">{children}</EscrowProvider>;
}

import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { EscrowProvider } from "@/lib/escrow-context";

export default async function VersionLayout({ params, children }: {
  readonly params: Promise<{ version: string }>;
  readonly children: ReactNode;
}) {
  const { version } = await params;
  if (version !== "v2" && version !== "v3") notFound();
  return <EscrowProvider version={version}>{children}</EscrowProvider>;
}

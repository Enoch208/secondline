import type { ReactNode } from "react";

import { Layout } from "@/components/layout/Layout";

export default function AppLayout({ children }: { readonly children: ReactNode }) {
  return <Layout>{children}</Layout>;
}

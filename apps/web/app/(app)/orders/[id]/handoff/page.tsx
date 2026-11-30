import { notFound } from "next/navigation";

import { HandoffView } from "@/components/handoff/handoff-view";

export default async function HandoffPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ m?: string }>;
}) {
  const { id } = await params;
  const { m } = await searchParams;
  if (!/^\d{1,30}$/.test(id)) notFound();
  const preselect = m !== undefined && /^\d{1,2}$/.test(m) ? Number(m) : null;
  return <HandoffView orderId={BigInt(id)} preselect={preselect} />;
}

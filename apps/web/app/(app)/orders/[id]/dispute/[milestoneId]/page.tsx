import { notFound } from "next/navigation";

import { DisputeView } from "@/components/dispute/dispute-view";

export default async function DisputePage({ params }: { params: Promise<{ id: string; milestoneId: string }> }) {
  const { id, milestoneId } = await params;
  if (!/^\d{1,30}$/.test(id) || !/^\d{1,2}$/.test(milestoneId) || Number(milestoneId) > 15) notFound();
  return <DisputeView orderId={BigInt(id)} milestoneId={Number(milestoneId)} />;
}

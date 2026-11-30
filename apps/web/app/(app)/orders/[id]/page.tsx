import { notFound } from "next/navigation";

import { OrderDetail } from "@/components/order/order-detail";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,30}$/.test(id)) notFound();
  return <OrderDetail orderId={BigInt(id)} />;
}

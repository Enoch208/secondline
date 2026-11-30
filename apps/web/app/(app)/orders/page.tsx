import Link from "next/link";

import { Add01Icon, Icon } from "@/components/icon";
import { DeploymentNotice } from "@/components/orders/notice";
import { OrderList, OrderLookup } from "@/components/orders/order-list";
import { OrvButton } from "@/components/orv";
import { PageHeader } from "@/components/pages/PageHeader";

export const metadata = { title: "Orders · SECONDLINE" };

export default function OrdersPage() {
  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 p-6 max-[809.98px]:p-4">
      <PageHeader
        title="Orders"
        description="Orders where your wallet is the customer, the original provider or a replacement. Found from contract events, then confirmed against current contract state."
        actions={
          <>
            <OrderLookup />
            <OrvButton size="sm" asChild>
              <Link href="/orders/new">
                <Icon icon={Add01Icon} size={14} />
                New order
              </Link>
            </OrvButton>
          </>
        }
      />
      <DeploymentNotice />
      <OrderList />
    </div>
  );
}

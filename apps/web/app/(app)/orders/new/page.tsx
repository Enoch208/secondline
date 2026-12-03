import { CreateOrder } from "@/components/create/create-order";
import { DeploymentNotice } from "@/components/orders/notice";
import { PageHeader } from "@/components/pages/PageHeader";
import { createTarget, deployments } from "@/lib/deployment";
import { EscrowProvider } from "@/lib/escrow-context";

export const metadata = { title: "New order · SECONDLINE" };

export default function NewOrderPage() {
  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col gap-6 p-6 max-[809.98px]:p-4">
      <PageHeader
        title="New order"
        description="Name the provider and an independent resolver, price each milestone, then fund the exact total. Scope stays private: only salted hashes go on chain."
      />
      <DeploymentNotice />
      <EscrowProvider version={createTarget(deployments)?.version ?? "v2"}>
        <CreateOrder />
      </EscrowProvider>
    </div>
  );
}

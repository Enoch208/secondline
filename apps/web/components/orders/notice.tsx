import { Alert02Icon, Icon } from "@/components/icon";
import { createTarget, deployments } from "@/lib/deployment";
import { cn } from "@/lib/utils";

const TONE = {
  warning: "bg-orv-warning-bg text-orv-warning-ink",
  danger: "bg-orv-danger-bg text-orv-danger",
  info: "bg-orv-info-bg text-orv-info-ink",
} as const;

export function Banner({ tone, children }: { readonly tone: keyof typeof TONE; readonly children: string }) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex items-start gap-3 orv-sq orv-sq-12 px-4 py-3 text-[13px] leading-[1.5]", TONE[tone])}>
      <Icon icon={Alert02Icon} size={16} className="mt-0.5 shrink-0" />
      <p>{children}</p>
    </div>
  );
}

export function DeploymentNotice() {
  return createTarget(deployments) === null ? <Banner tone="warning">{deployments.reason}</Banner> : null;
}

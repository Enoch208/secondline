import Link from "next/link";
import type { ReactNode } from "react";

import { OrvButton } from "@/components/orv";
import { cn } from "@/lib/utils";

export function CtaLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <span className={cn("relative inline-flex", className)}>
      <OrvButton asChild className="w-full">
        <Link href={href}>{children}</Link>
      </OrvButton>
    </span>
  );
}

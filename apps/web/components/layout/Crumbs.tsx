"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { crumbsFor } from "@/lib/crumbs";

export function Crumbs() {
  const crumbs = crumbsFor(usePathname());
  return (
    <ol className="flex min-w-0 items-center gap-2 text-[13px] tracking-[-0.01em]">
      {crumbs.map((crumb, index) => (
        <li key={crumb.to} className="flex min-w-0 items-center gap-2">
          {index > 0 && <span className="text-orv-ink-3">/</span>}
          {index === crumbs.length - 1 ? (
            <span className="truncate font-medium">{crumb.label}</span>
          ) : (
            <Link href={crumb.to} className="truncate text-orv-ink-2 hover:text-foreground">
              {crumb.label}
            </Link>
          )}
        </li>
      ))}
    </ol>
  );
}

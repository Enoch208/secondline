"use client";

import { useTheme } from "next-themes";

import { Icon, Moon02Icon, Sun03Icon } from "@/components/icon";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className={cn(
        "relative grid size-10 place-items-center rounded-full text-orv-ink-2 transition-colors duration-150 ease-orv",
        "hover:bg-orv-ink-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        className,
      )}
    >
      <span className="sr-only dark:hidden">Switch to dark theme</span>
      <span className="sr-only hidden dark:inline">Switch to light theme</span>
      <Icon
        icon={Moon02Icon}
        size={18}
        className="col-start-1 row-start-1 transition-[opacity,transform] duration-200 ease-orv dark:rotate-45 dark:scale-75 dark:opacity-0"
      />
      <Icon
        icon={Sun03Icon}
        size={18}
        className="col-start-1 row-start-1 -rotate-45 scale-75 opacity-0 transition-[opacity,transform] duration-200 ease-orv dark:rotate-0 dark:scale-100 dark:opacity-100"
      />
    </button>
  );
}

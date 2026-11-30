import Link from "next/link";

import { OrvButton, Reveal } from "@/components/orv";
import { SecondlineMark } from "@/components/orv/orvane-mark";
import { NAV } from "@/content/landing-copy";

import { CtaLink } from "./CtaLink";
import { ThemeToggle } from "./ThemeToggle";

export function LandingNav() {
  return (
    <div className="sticky top-0 z-50 px-6 pt-5 max-[809.98px]:px-4">
      <Reveal trigger="mount" y={-12} duration={0.8} className="mx-auto max-w-[956px]">
        <nav
          aria-label="Primary"
          className="flex h-12 items-center gap-2 rounded-full bg-[var(--orv-glass)] p-1 backdrop-blur-[16px] max-[809.98px]:rounded-[24px]"
        >
          <Link
            href="/"
            className="flex h-10 items-center gap-2 rounded-full pl-3 pr-2 focus-visible:outline-2 focus-visible:outline-ring"
            aria-label="SECONDLINE home"
          >
            <SecondlineMark size={24} />
            <span className="t-wordmark">secondline</span>
          </Link>
          <ul className="mx-auto flex items-center gap-1 max-[809.98px]:hidden">
            {NAV.links.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  className="rounded-full px-3 py-2 t-body-s text-orv-ink-2 transition-[background-color,color] duration-200 ease-orv hover:bg-orv-ink-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2 max-[809.98px]:ml-auto">
            <ThemeToggle />
            <OrvButton variant="secondary" asChild className="max-[1199.98px]:hidden">
              <a href={NAV.secondary.href}>{NAV.secondary.label}</a>
            </OrvButton>
            <CtaLink href={NAV.primary.href}>
              <span className="max-[809.98px]:hidden">{NAV.primary.label}</span>
              <span className="hidden max-[809.98px]:inline">{NAV.primaryShort}</span>
            </CtaLink>
          </div>
        </nav>
      </Reveal>
    </div>
  );
}

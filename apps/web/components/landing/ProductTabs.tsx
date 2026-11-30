"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";

import { Icon, Tick02Icon } from "@/components/icon";
import { Atmosphere, Reveal, Section, SectionHeader } from "@/components/orv";
import { PRODUCT } from "@/content/landing-copy";
import { cn } from "@/lib/utils";

import { CtaLink } from "./CtaLink";
import { TABS } from "./product-tabs-data";

export function ProductTabs() {
  const [active, setActive] = useState(0);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const base = useId();
  const tab = TABS[active];

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const delta = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (active + delta + TABS.length) % TABS.length;
    setActive(next);
    refs.current[next]?.focus();
  };

  if (tab === undefined) return null;

  return (
    <Section id="product">
      <SectionHeader eyebrow={PRODUCT.eyebrow} title={PRODUCT.title} subtitle={PRODUCT.subtitle} />
      <div
        role="tablist"
        aria-label="Product surfaces"
        onKeyDown={onKey}
        className="mt-20 grid grid-cols-6 gap-2 max-[1199.98px]:mt-16 max-[809.98px]:mt-12 max-[809.98px]:flex max-[809.98px]:overflow-x-auto max-[809.98px]:[mask-image:linear-gradient(90deg,#000_92%,transparent)]"
      >
        {TABS.map((t, i) => (
          <Reveal key={t.id} y={16} delay={i * 0.08} duration={0.8} amount={0.2} className="max-[809.98px]:shrink-0">
            <button
              ref={(el) => {
                refs.current[i] = el;
              }}
              role="tab"
              id={`${base}-tab-${t.id}`}
              aria-selected={i === active}
              aria-controls={`${base}-panel`}
              tabIndex={i === active ? 0 : -1}
              onClick={() => setActive(i)}
              className={cn(
                "flex w-full flex-col items-start gap-3 orv-sq orv-sq-12 p-3.5 text-left transition-colors duration-200 ease-orv",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-[809.98px]:w-[148px]",
                i === active ? "bg-orv-inverse text-white dark:bg-orv-inverse-raised" : "bg-card text-foreground hover:bg-orv-surface-2",
              )}
            >
              <Icon icon={t.icon} size={20} />
              <span className="t-label">{t.label}</span>
            </button>
          </Reveal>
        ))}
      </div>

      <Reveal y={24} duration={0.9} amount={0.2} className="mt-6">
        <div
          role="tabpanel"
          id={`${base}-panel`}
          aria-labelledby={`${base}-tab-${tab.id}`}
          className="grid min-h-[560px] grid-cols-2 overflow-hidden orv-sq bg-card max-[1199.98px]:min-h-[480px] max-[809.98px]:grid-cols-1"
        >
          <div key={`copy-${tab.id}`} className="orv-swap flex flex-col p-16 max-[1199.98px]:p-10 max-[809.98px]:p-6">
            <h3 className="t-title-l text-foreground">{tab.label}</h3>
            <p className="t-body-l mt-4 text-orv-ink-2">{tab.body}</p>
            <ul className="mt-8 flex flex-col gap-3">
              {tab.checks.map((c) => (
                <li key={c} className="t-body-m flex items-center gap-3 text-foreground">
                  <Icon icon={Tick02Icon} size={16} className="shrink-0 text-primary" />
                  {c}
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-12">
              <CtaLink href={tab.href}>{PRODUCT.cta}</CtaLink>
            </div>
          </div>
          <div key={`art-${tab.id}`} className="orv-swap relative min-h-[420px] overflow-hidden max-[809.98px]:min-h-[380px]">
            <Atmosphere id={tab.image} className="absolute inset-0" />
            <div className="absolute left-[16%] right-[10%] top-[14%]">
              <tab.Inset />
            </div>
            <div className="absolute bottom-[12%] left-[8%] w-[200px] orv-sq orv-sq-12 bg-orv-inverse/95 p-3 text-white backdrop-blur-md">
              <p className="text-[10px] text-white/70">{tab.badge.kicker}</p>
              <p className="tnum mt-1 text-[22px] font-medium leading-none tracking-[-0.04em]">{tab.badge.value}</p>
              <p className="mt-1.5 text-[10px] text-white/60">{tab.badge.sub}</p>
            </div>
          </div>
        </div>
      </Reveal>
    </Section>
  );
}

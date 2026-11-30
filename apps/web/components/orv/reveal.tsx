import { motion } from "motion/react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export const EASE = [0.4, 0, 0, 1] as const;

type Trigger = "inView" | "mount";
type RevealTag = "div" | "span" | "p" | "li" | "section" | "article" | "figure" | "header";

function frames(y: number, scale?: number) {
  const initial = { opacity: 0, y, ...(scale === undefined ? {} : { scale }) };
  const target = { opacity: 1, y: 0, ...(scale === undefined ? {} : { scale: 1 }) };
  return { initial, target };
}

export function Reveal({
  children,
  y = 16,
  scale,
  delay = 0,
  duration = 0.9,
  amount = 0.3,
  as = "div",
  trigger = "inView",
  ease = EASE,
  className,
}: {
  children: ReactNode;
  ease?: readonly [number, number, number, number];
  y?: number;
  scale?: number;
  delay?: number;
  duration?: number;
  amount?: number;
  as?: RevealTag;
  trigger?: Trigger;
  className?: string;
}) {
  const Comp = motion[as];
  const { initial, target } = frames(y, scale);
  const transition = { duration, delay, ease: [...ease] as [number, number, number, number] };
  return trigger === "mount" ? (
    <Comp className={className} data-reveal="mount" initial={initial} animate={target} transition={transition}>
      {children}
    </Comp>
  ) : (
    <Comp
      className={className}
      data-reveal="in-view"
      initial={initial}
      whileInView={target}
      viewport={{ once: true, amount }}
      transition={transition}
    >
      {children}
    </Comp>
  );
}

export function RevealLines({
  lines,
  y = 16,
  start = 0.1,
  stagger = 0.06,
  duration = 0.9,
  amount = 0.5,
  trigger = "inView",
  className,
}: {
  lines: readonly string[];
  y?: number;
  start?: number;
  stagger?: number;
  duration?: number;
  amount?: number;
  trigger?: Trigger;
  className?: string;
}) {
  const { initial, target } = frames(y);
  return (
    <>
      {lines.map((line, i) => {
        const transition = { duration, delay: start + i * stagger, ease: EASE };
        const common = { className: cn("block", className), "data-line": i, "data-reveal": trigger === "mount" ? "mount" : "in-view", initial, transition };
        return trigger === "mount" ? (
          <motion.span key={i} {...common} animate={target}>
            {line}
          </motion.span>
        ) : (
          <motion.span key={i} {...common} whileInView={target} viewport={{ once: true, amount }}>
            {line}
          </motion.span>
        );
      })}
    </>
  );
}

import Link from "next/link";

import { Reveal } from "@/components/orv";
import { SecondlineMark } from "@/components/orv/orvane-mark";
import { FOOTER } from "@/content/landing-copy";

const WORDMARK_EASE = [0.22, 1, 0.36, 1] as const;

const linkClass =
  "t-body-s text-white opacity-80 transition-opacity duration-200 ease-orv hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-white";

function Status() {
  return (
    <span className="t-body-s flex items-center gap-2 text-white/70">
      <span aria-hidden className="size-2 rounded-full bg-white/30" />
      <span>{FOOTER.status}</span>
    </span>
  );
}

export function Footer() {
  return (
    <footer className="bg-orv-inverse text-white">
      <div className="mx-auto max-w-[1200px] px-6 pt-40 max-[1199.98px]:pt-30 max-[809.98px]:px-4 max-[809.98px]:pt-24">
        <div className="mx-auto max-w-[956px]">
          <div className="grid grid-cols-[392px_1fr_1fr_1fr] gap-10 max-[1199.98px]:grid-cols-[1.4fr_1fr_1fr_1fr] max-[809.98px]:grid-cols-2 max-[809.98px]:gap-8">
            <div className="max-[809.98px]:col-span-2">
              <a href="#top" className="inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-white" aria-label="Back to top">
                <SecondlineMark size={28} />
                <span className="t-wordmark">secondline</span>
              </a>
              <p className="t-body-l mt-6 max-w-[260px] text-white/60">{FOOTER.tagline}</p>
              <p className="t-caption mt-14 text-white/60 max-[809.98px]:mt-6">
                © 2026 SECONDLINE
                <br />
                {FOOTER.built}
              </p>
            </div>
            {FOOTER.columns.map((col) => (
              <nav key={col.title} aria-label={col.title}>
                <p className="t-caption text-white/50">{col.title}</p>
                <ul className="mt-5 flex flex-col gap-3">
                  {col.links.map((l) => (
                    <li key={l.label}>
                      {l.href.startsWith("/") ? (
                        <Link href={l.href} className={linkClass}>
                          {l.label}
                        </Link>
                      ) : (
                        <a href={l.href} className={linkClass}>
                          {l.label}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>

          <div className="mt-20 flex flex-wrap items-center justify-between gap-4 max-[809.98px]:mt-12">
            <p className="t-body-s text-white/50">{FOOTER.note}</p>
            <Status />
          </div>

          <div aria-hidden className="relative mt-16 select-none overflow-hidden max-[809.98px]:mt-10">
            <Reveal y={60} duration={1.4} ease={WORDMARK_EASE} amount={0.1}>
              <p
                className="whitespace-nowrap text-center font-medium leading-[0.78] tracking-[-0.06em] text-transparent [-webkit-text-stroke:1px_rgb(255_255_255/0.18)]"
                style={{ fontSize: "clamp(64px, 16vw, 186px)" }}
              >
                secondline
              </p>
            </Reveal>
          </div>
        </div>
      </div>
    </footer>
  );
}

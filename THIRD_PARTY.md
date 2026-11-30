# Third-party software

SECONDLINE is MIT licensed. It builds on the following projects, each under its own license. Versions are the exact pinned versions in `pnpm-lock.yaml` and `contracts/lib`.

## Contracts (vendored in `contracts/lib`)

| Project | Version | License | Used for |
|---|---|---|---|
| OpenZeppelin Contracts | 5.6.1 | MIT | ReentrancyGuard, SafeERC20, ECDSA, IERC20, IERC1271 |
| forge-std | 1.15.0 | MIT OR Apache-2.0 | Tests and deploy script |

## Web app and protocol package

| Project | Version | License |
|---|---|---|
| Next.js | 16.4.6 | MIT |
| React | 19.3.1 | MIT |
| wagmi | 3.7.11 | MIT |
| viem | 2.58.4 | MIT |
| TanStack Query | 5.108.4 | MIT |
| zod | 4.6.7 | MIT |
| Tailwind CSS | 4.3.5 | MIT |
| motion | 14.9.1 | MIT |
| Lenis | 1.3.27 | MIT |
| next-themes | 0.4.6 | MIT |
| Radix UI Slot | 1.5.0 | MIT |
| clsx | 2.1.1 | MIT |
| tailwind-merge | 3.7.1 | MIT |
| Hugeicons (free icons, React) | 4.4.0 / 1.1.10 | MIT |

## Fonts

| Font | Package | License |
|---|---|---|
| Open Sauce One | @fontsource/open-sauce-one 5.3.0 | SIL Open Font License 1.1 |
| Geist Mono | @fontsource-variable/geist-mono 5.3.0 | SIL Open Font License 1.1 |

## Design

The interface reuses the author's own design system and components from an earlier project, Orvane. That system's spacing, type scale and component anatomy were measured from a public Framer template; no template assets, copy or code are included.

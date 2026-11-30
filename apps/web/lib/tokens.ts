
export type TokenName =
  | "page"
  | "surface"
  | "surface2"
  | "border"
  | "ink"
  | "ink2Solid"
  | "inverse"
  | "inverseRaised"
  | "accent"
  | "accentInk"
  | "accentBrand"
  | "accentSheen"
  | "success"
  | "warning"
  | "warningBg"
  | "danger"
  | "live";

export const TOKENS: { light: Record<TokenName, string>; dark: Record<TokenName, string> } = {
  light: {
    page: "#F4F5F7",
    surface: "#FFFFFF",
    surface2: "#F1F1F1",
    border: "#E8E8E8",
    ink: "#181818",
    ink2Solid: "#6B6E75",
    inverse: "#101A25",
    inverseRaised: "#1B2633",
    accent: "#0A7A70",
    accentInk: "#FFFFFF",
    accentBrand: "#0C8C80",
    accentSheen: "#5FD4C6",
    success: "#15803D",
    warning: "#B45309",
    warningBg: "#FFF7E6",
    danger: "#B91C1C",
    live: "#34C759",
  },
  dark: {
    page: "#141518",
    surface: "#1F2024",
    surface2: "#27282D",
    border: "#2E2F34",
    ink: "#F4F5F7",
    ink2Solid: "#9699A1",
    inverse: "#0B0B0D",
    inverseRaised: "#38393F",
    accent: "#2EC4B6",
    accentInk: "#0B0B0D",
    accentBrand: "#0C8C80",
    accentSheen: "#5FD4C6",
    success: "#4ADE80",
    warning: "#FBBF24",
    warningBg: "#3E3624",
    danger: "#F87171",
    live: "#34C759",
  },
};

function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!);
}

export function contrast(fg: string, bg: string): number {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return Math.round(((hi! + 0.05) / (lo! + 0.05)) * 100) / 100;
}

export function composite(fg: string, alpha: number, bg: string): string {
  const p = (h: string) => [0, 2, 4].map((i) => parseInt(h.replace("#", "").slice(i, i + 2), 16));
  const f = p(fg);
  const b = p(bg);
  return `#${f.map((v, i) => Math.round(v * alpha + b[i]! * (1 - alpha)).toString(16).padStart(2, "0")).join("")}`;
}

type ChipSpec = { ink: string; tint: string; alpha: number };

export const CHIPS: { light: Record<string, ChipSpec>; dark: Record<string, ChipSpec> } = {
  light: {
    success: { ink: "#166534", tint: "#15803D", alpha: 0.1 },
    info: { ink: "#086A61", tint: "#0A7A70", alpha: 0.1 },
    neutral: { ink: "#5E6168", tint: "#181818", alpha: 0.06 },
    danger: { ink: "#B91C1C", tint: "#B91C1C", alpha: 0.08 },
    warning: { ink: "#92400E", tint: "#FFF7E6", alpha: 1 },
  },
  dark: {
    success: { ink: "#4ADE80", tint: "#4ADE80", alpha: 0.12 },
    info: { ink: "#2EC4B6", tint: "#2EC4B6", alpha: 0.14 },
    neutral: { ink: "#A8ABB2", tint: "#F4F5F7", alpha: 0.08 },
    danger: { ink: "#F87171", tint: "#F87171", alpha: 0.12 },
    warning: { ink: "#FBBF24", tint: "#FBBF24", alpha: 0.14 },
  },
};

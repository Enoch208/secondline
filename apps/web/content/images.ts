export type AtmosphereId =
  | "hero-backdrop"
  | "panel-recovery-room"
  | "panel-decision-canvas"
  | "panel-forked-futures"
  | "panel-approval"
  | "panel-report"
  | "panel-agent"
  | "story-still"
  | "cta-visual";

export const AVAILABLE_IMAGES: ReadonlySet<string> = new Set<AtmosphereId>([
  "hero-backdrop",
  "panel-recovery-room",
  "panel-decision-canvas",
  "panel-forked-futures",
  "panel-approval",
  "panel-report",
  "panel-agent",
  "story-still",
  "cta-visual",
]);

export const IMAGE_VERSION: Readonly<Record<AtmosphereId, string>> = {
  "hero-backdrop": "3",
  "panel-recovery-room": "1",
  "panel-decision-canvas": "1",
  "panel-forked-futures": "1",
  "panel-approval": "1",
  "panel-report": "1",
  "panel-agent": "1",
  "story-still": "1",
  "cta-visual": "1",
};

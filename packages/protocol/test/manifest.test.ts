import { describe, expect, it } from "vitest";
import { manifestHash, parseManifest, randomSalt, type HandoffManifest } from "../src/manifest";

const manifest = (): HandoffManifest => ({
  schema: "secondline.handoff/1",
  chainId: 1990,
  contract: "0x00000000000000000000000000000000000000aa",
  orderId: "1",
  revision: "2",
  termsHash: `0x${"11".repeat(32)}`,
  milestoneIds: [1],
  acceptedEvidence: [{ milestoneId: 0, evidenceHash: `0x${"22".repeat(32)}` }],
  workSummary: "Design system delivered and accepted.",
  outstandingScope: "Implement checkout pages.",
  accessChecklist: ["Repository read access"],
  files: [{ label: "design.fig", sha256: "a".repeat(64) }],
  rightsStatement: "Customer grants the replacement a licence to modify delivered work.",
  salt: randomSalt(),
});

describe("handoff manifest", () => {
  it("round-trips through JSON with the same commitment", () => {
    const original = manifest();
    const restored = parseManifest(JSON.stringify(original, null, 2));
    expect(manifestHash(restored)).toBe(manifestHash(original));
  });

  it("changes the commitment when any byte of scope changes", () => {
    const original = manifest();
    expect(manifestHash({ ...original, outstandingScope: "Implement checkout pages!" })).not.toBe(
      manifestHash(original),
    );
  });

  it("uses a fresh 128-bit salt", () => {
    expect(randomSalt()).toMatch(/^0x[0-9a-f]{32}$/);
    expect(randomSalt()).not.toBe(randomSalt());
  });

  it("rejects malformed packages", () => {
    expect(() => parseManifest(JSON.stringify({ ...manifest(), chainId: "1990" }))).toThrow();
  });
});

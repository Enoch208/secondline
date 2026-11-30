import { bytesToHex, type Hex } from "viem";
import { z } from "zod";
import { commitment, type Json } from "./canonical";

const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/);
const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/);
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);

export const handoffFileSchema = z.object({
  label: z.string().min(1).max(120),
  sha256,
  reference: z.string().max(500).optional(),
});

export const handoffManifestSchema = z.object({
  schema: z.literal("secondline.handoff/1"),
  chainId: z.number().int().positive(),
  contract: address,
  orderId: z.string().regex(/^\d+$/),
  revision: z.string().regex(/^\d+$/),
  termsHash: hex32,
  milestoneIds: z.array(z.number().int().min(0).max(15)).min(1).max(16),
  acceptedEvidence: z.array(z.object({ milestoneId: z.number().int().min(0), evidenceHash: hex32 })),
  workSummary: z.string().max(4000),
  outstandingScope: z.string().min(1).max(4000),
  accessChecklist: z.array(z.string().min(1).max(200)).max(40),
  files: z.array(handoffFileSchema).max(64),
  rightsStatement: z.string().min(1).max(2000),
  salt: z.string().regex(/^0x[0-9a-f]{32}$/),
});

export type HandoffManifest = z.infer<typeof handoffManifestSchema>;

export function randomSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export function manifestHash(manifest: HandoffManifest): Hex {
  return commitment(handoffManifestSchema.parse(manifest) as Json);
}

export function parseManifest(text: string): HandoffManifest {
  return handoffManifestSchema.parse(JSON.parse(text));
}

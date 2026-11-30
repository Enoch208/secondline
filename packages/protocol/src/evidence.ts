import type { Hex } from "viem";
import { z } from "zod";
import { commitment, type Json } from "./canonical";

const salt = z.string().regex(/^0x[0-9a-f]{32}$/);

export const evidencePackageSchema = z.object({
  schema: z.literal("secondline.evidence/1"),
  chainId: z.number().int().positive(),
  contract: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
  orderId: z.string().regex(/^\d+$/),
  milestoneId: z.number().int().min(0).max(15),
  summary: z.string().min(1).max(4000),
  files: z.array(z.object({ label: z.string().min(1).max(200), sha256: z.string().regex(/^[0-9a-f]{64}$/) })).max(64),
  salt,
});

export type EvidencePackage = z.infer<typeof evidencePackageSchema>;

export const reasonSchema = z.object({ schema: z.literal("secondline.reason/1"), text: z.string().min(1).max(4000), salt });
export type Reason = z.infer<typeof reasonSchema>;

export function evidenceHash(evidence: EvidencePackage): Hex {
  return commitment(evidencePackageSchema.parse(evidence) as Json);
}

export function reasonHash(reason: Reason): Hex {
  return commitment(reasonSchema.parse(reason) as Json);
}

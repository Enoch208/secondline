import type { Hex } from "viem";
import { z } from "zod";
import { commitment, type Json } from "./canonical";

const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/);
const digits = z.string().regex(/^\d+$/);
const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/);
const salt = z.string().regex(/^0x[0-9a-f]{32}$/);

export const scopeSchema = z.object({ title: z.string().min(1).max(120), scope: z.string().min(1).max(4000), salt });
export type Scope = z.infer<typeof scopeSchema>;

export const termsPackageSchema = z.object({
  schema: z.literal("secondline.terms/1"),
  chainId: z.number().int().positive(),
  contract: address,
  customer: address,
  provider: address,
  resolver: address,
  asset: address,
  reviewSeconds: digits,
  graceSeconds: digits,
  acceptBy: digits,
  milestones: z
    .array(z.object({ id: z.number().int().min(0).max(15), amount: digits, dueAt: digits, scopeHash: hex32, scope: scopeSchema }))
    .min(1)
    .max(16),
  notes: z.string().max(4000),
  salt,
});

export type TermsPackage = z.infer<typeof termsPackageSchema>;

export function scopeHash(scope: Scope): Hex {
  return commitment(scopeSchema.parse(scope) as Json);
}

export function termsHash(terms: TermsPackage): Hex {
  return commitment(termsPackageSchema.parse(terms) as Json);
}

export function parseTermsPackage(text: string): TermsPackage {
  return termsPackageSchema.parse(JSON.parse(text));
}

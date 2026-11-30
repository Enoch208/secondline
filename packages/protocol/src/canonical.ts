import { keccak256, stringToBytes, type Hex } from "viem";

export type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json };

function canonicalNumber(value: number): string {
  if (!Number.isFinite(value)) throw new TypeError("Non-finite numbers cannot be canonicalized");
  return JSON.stringify(value);
}

export function canonicalize(value: Json): string {
  if (value === null || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") return canonicalNumber(value);
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item: Json) => canonicalize(item)).join(",")}]`;
  const record = value as { readonly [key: string]: Json };
  const keys = Object.keys(record).sort();
  const members = keys.map((key) => `${JSON.stringify(key)}:${canonicalize(record[key] ?? null)}`);
  return `{${members.join(",")}}`;
}

export function commitment(value: Json): Hex {
  return keccak256(stringToBytes(canonicalize(value)));
}

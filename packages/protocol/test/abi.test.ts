import { toEventSelector, toFunctionSelector, type Abi, type AbiEvent, type AbiFunction } from "viem";
import { formatAbiItem } from "viem/utils";
import { describe, expect, it } from "vitest";

import { escrowAbi } from "../src/abi";
import { escrowCommonAbi } from "../src/abi-common";
import { escrowV3Abi } from "../src/abi-v3";

const functionOf = (abi: Abi, name: string): AbiFunction => {
  const item = abi.find((entry): entry is AbiFunction => entry.type === "function" && entry.name === name);
  if (item === undefined) throw new Error(`missing function ${name}`);
  return item;
};
const eventOf = (abi: Abi, name: string): AbiEvent => {
  const item = abi.find((entry): entry is AbiEvent => entry.type === "event" && entry.name === name);
  if (item === undefined) throw new Error(`missing event ${name}`);
  return item;
};
const outputs = (item: AbiFunction) => formatAbiItem({ type: "function", name: "outputs", inputs: item.outputs, outputs: [], stateMutability: "view" });
const errorSignatures = (abi: Abi) => abi.filter((entry) => entry.type === "error").map((entry) => formatAbiItem(entry));

const names = (abi: Abi, type: "function" | "event") => abi.flatMap((entry) => (entry.type === type ? [entry.name] : []));

describe("generated escrow ABIs", () => {
  it("keeps every common function and event identical on v2 and v3", () => {
    const functions = names(escrowCommonAbi, "function");
    const events = names(escrowCommonAbi, "event");
    expect(functions).toHaveLength(18);
    expect(events).toHaveLength(11);
    for (const name of functions) {
      const common = functionOf(escrowCommonAbi, name);
      for (const side of [functionOf(escrowAbi, name), functionOf(escrowV3Abi, name)]) {
        expect(toFunctionSelector(side)).toBe(toFunctionSelector(common));
        expect(outputs(side)).toEqual(outputs(common));
        expect(side.stateMutability).toBe(common.stateMutability);
      }
    }
    for (const name of events) {
      const common = eventOf(escrowCommonAbi, name);
      for (const side of [eventOf(escrowAbi, name), eventOf(escrowV3Abi, name)]) {
        expect(toEventSelector(side)).toBe(toEventSelector(common));
        expect(formatAbiItem(side)).toBe(formatAbiItem(common));
      }
    }
  });

  it("leaves version-specific entries out", () => {
    const present = new Set<string>(escrowCommonAbi.flatMap((entry) => ("name" in entry ? [entry.name] : [])));
    for (const name of ["getMilestone", "migrate", "refundOpen", "resolveMutually", "withdrawTo", "settleStalledDispute", "shortfall", "Withdrawn"]) {
      expect(present.has(name)).toBe(false);
    }
    expect(escrowCommonAbi.map((entry) => entry.type as string)).not.toContain("constructor");
  });

  it("decodes every v2 and v3 error", () => {
    const common = new Set(errorSignatures(escrowCommonAbi));
    const expected = new Set([...errorSignatures(escrowAbi), ...errorSignatures(escrowV3Abi)]);
    expect(common).toEqual(expected);
    expect(common.size).toBe(escrowCommonAbi.filter((entry) => entry.type === "error").length);
    for (const signature of ["StaleRevision", "StaleVersion", "ItemsHashMismatch", "InvalidProviderSignature", "NotDisputeParty", "ResolutionWindowOpen", "InvalidCounterpartySignature", "InvalidRecipient"]) {
      expect([...common].some((entry) => entry.startsWith(`${signature}(`))).toBe(true);
    }
  });
});

import { describe, expect, it } from "vitest";

import { plausibleGas, staleEstimateMessage } from "./checked-gas";

function answers(...values: bigint[]) {
  const queue = [...values];
  let calls = 0;
  const estimate = async () => {
    calls += 1;
    const next = queue.shift();
    if (next === undefined) throw new Error("no more estimates");
    return next;
  };
  return { estimate, calls: () => calls };
}

describe("plausibleGas", () => {
  it("adds a 20% margin to a real estimate", async () => {
    await expect(plausibleGas(answers(63_118n).estimate)).resolves.toBe(75_741n);
  });

  it("asks again when the RPC answers with intrinsic gas from a stale state", async () => {
    const rpc = answers(21_204n, 63_118n);
    await expect(plausibleGas(rpc.estimate)).resolves.toBe(75_741n);
    expect(rpc.calls()).toBe(2);
  });

  it("sends nothing after three stale answers", async () => {
    const rpc = answers(21_204n, 21_204n, 21_204n, 63_118n);
    await expect(plausibleGas(rpc.estimate)).rejects.toThrow(staleEstimateMessage);
    expect(rpc.calls()).toBe(3);
  });
});

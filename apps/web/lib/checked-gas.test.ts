import { escrowCommonAbi, qusdcMainnet } from "@secondline/protocol";
import { encodeFunctionData, erc20Abi, keccak256, toHex } from "viem";
import { describe, expect, it } from "vitest";

import { intrinsicGas, plausibleGas, staleEstimateMessage, staleGasFloor } from "./checked-gas";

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

const escrow = "0x087780141702e87917bC1606dbEa341654a7D527";
const acceptCall = encodeFunctionData({ abi: escrowCommonAbi, functionName: "acceptOrder", args: [1n] });
const approveCall = encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [escrow, 500_000_000n] });

function createOrderCall(count: number) {
  const milestones = Array.from({ length: count }, (_, index) => ({
    amount: 10n ** 18n + BigInt(index),
    dueAt: 1_800_000_000n + BigInt(index) * 86_400n,
    scopeHash: keccak256(toHex(`scope ${index}`)),
  }));
  const input = {
    provider: "0xd97ba75f16E872Dea0Ac3f2D60570792DEb28167",
    resolver: "0x27651C3DADfa20a12EBF2F287a5d20EBad195110",
    asset: qusdcMainnet.address,
    acceptBy: 1_799_000_000n,
    termsHash: keccak256(toHex("terms")),
    milestones,
  } as const;
  return encodeFunctionData({ abi: escrowCommonAbi, functionName: "createOrder", args: [input] });
}

describe("intrinsicGas", () => {
  it("matches the stale answer QIE returned for a selector and one small uint256", () => {
    expect(acceptCall).toHaveLength(2 + 2 * 36);
    expect(intrinsicGas(acceptCall)).toBe(21_204n);
  });

  it("charges 4 per zero byte and 16 per non-zero byte on top of 21,000", () => {
    expect(intrinsicGas("0x")).toBe(21_000n);
    expect(intrinsicGas("0x0001")).toBe(21_020n);
  });

  it("puts a 16-milestone createOrder above the old fixed 30,000 floor", () => {
    expect(intrinsicGas(createOrderCall(16))).toBeGreaterThan(30_000n);
  });
});

describe("staleGasFloor", () => {
  it("covers the EIP-7623 calldata floor plus 2,000 of headroom", () => {
    expect(staleGasFloor("0x")).toBe(23_000n);
    expect(staleGasFloor("0x0001")).toBe(21_000n + 10n + 40n + 2_000n);
  });

  it("sits above the intrinsic gas of every call", () => {
    for (const data of [acceptCall, approveCall, createOrderCall(2), createOrderCall(16)]) {
      expect(staleGasFloor(data)).toBeGreaterThan(intrinsicGas(data));
    }
  });
});

describe("plausibleGas", () => {
  const floor = staleGasFloor(acceptCall);

  it("adds a 20% margin to a real estimate", async () => {
    await expect(plausibleGas(answers(63_118n).estimate, floor)).resolves.toBe(75_741n);
  });

  it("asks again when the RPC answers with intrinsic gas from a stale state", async () => {
    const rpc = answers(21_204n, 63_118n);
    await expect(plausibleGas(rpc.estimate, floor)).resolves.toBe(75_741n);
    expect(rpc.calls()).toBe(2);
  });

  it("sends nothing after three stale answers", async () => {
    const rpc = answers(21_204n, 21_204n, 21_204n, 63_118n);
    await expect(plausibleGas(rpc.estimate, floor)).rejects.toThrow(staleEstimateMessage);
    expect(rpc.calls()).toBe(3);
  });

  it("accepts a measured non-zero to non-zero QUSDC approve of 29,861", async () => {
    const rpc = answers(29_861n);
    await expect(plausibleGas(rpc.estimate, staleGasFloor(approveCall))).resolves.toBe(35_833n);
    expect(rpc.calls()).toBe(1);
  });

  it("accepts a measured same-value QUSDC approve of 27,061", async () => {
    await expect(plausibleGas(answers(27_061n).estimate, staleGasFloor(approveCall))).resolves.toBe(32_473n);
  });

  it("refuses a 16-milestone createOrder whose estimate is only its intrinsic gas", async () => {
    const data = createOrderCall(16);
    const stale = intrinsicGas(data);
    const rpc = answers(stale, stale, stale);
    await expect(plausibleGas(rpc.estimate, staleGasFloor(data))).rejects.toThrow(staleEstimateMessage);
    expect(rpc.calls()).toBe(3);
  });
});

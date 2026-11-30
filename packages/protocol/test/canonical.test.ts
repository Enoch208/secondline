import { describe, expect, it } from "vitest";
import { canonicalize, commitment } from "../src/canonical";

describe("RFC 8785 canonicalization", () => {
  it("sorts keys by UTF-16 code units and strips whitespace", () => {
    expect(canonicalize({ b: 1, a: [true, null, "x"], "é": 0, A: {} })).toBe(
      '{"A":{},"a":[true,null,"x"],"b":1,"é":0}',
    );
  });

  it("serializes numbers like ECMAScript", () => {
    expect(canonicalize([1e21, 0.1, -0, 1e-7, 333333333.33333329])).toBe(
      "[1e+21,0.1,0,1e-7,333333333.3333333]",
    );
  });

  it("produces key-order independent commitments", () => {
    expect(commitment({ x: 1, y: [2, 3] })).toBe(commitment({ y: [2, 3], x: 1 }));
    expect(commitment({ x: 1 })).not.toBe(commitment({ x: 2 }));
  });

  it("rejects non-finite numbers", () => {
    expect(() => canonicalize(Number.NaN)).toThrow(TypeError);
  });
});

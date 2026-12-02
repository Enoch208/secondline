import { qieIdRecordStoreAbi } from "@secondline/protocol";
import { ContractFunctionExecutionError, ContractFunctionRevertedError, HttpRequestError } from "viem";
import { describe, expect, it } from "vitest";

import { revertAsMissing } from "./qie-id";

const expired = new ContractFunctionExecutionError(
  new ContractFunctionRevertedError({ abi: qieIdRecordStoreAbi, functionName: "resolveCurrency", message: "Metadata:domain expired" }),
  { abi: qieIdRecordStoreAbi, functionName: "resolveCurrency", args: ["old.qie", "qie"] },
);

describe("QIE ID reads tell a missing name apart from a broken network", () => {
  it("returns the value when the read succeeds", async () => {
    expect(await revertAsMissing(async () => "qie.qie")).toBe("qie.qie");
  });

  it("treats a contract revert, such as an expired name, as not found", async () => {
    expect(await revertAsMissing(async () => {
      throw expired;
    })).toBeNull();
  });

  it("lets a network failure through instead of pretending the name does not exist", async () => {
    await expect(revertAsMissing(async () => {
      throw new HttpRequestError({ url: "https://rpc1mainnet.qie.digital", status: 502 });
    })).rejects.toBeInstanceOf(HttpRequestError);
  });
});

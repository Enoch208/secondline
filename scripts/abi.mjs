import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { toEventSelector, toFunctionSelector } from "viem";

const root = new URL("../", import.meta.url);
const v2Candidates = [
  "contracts/out/SecondlineEscrowV2.sol/SecondlineEscrowV2.json",
  "contracts/out/ISecondlineEscrowV2.sol/ISecondlineEscrowV2.json",
];
const v3Candidates = [
  "contracts/out/SecondlineEscrowV3.sol/SecondlineEscrowV3.json",
  "contracts/out/SecondlineEscrowV3.json",
];
const commonFunctions = [
  "createOrder", "acceptOrder", "cancelUnaccepted", "submitMilestone", "approveMilestone", "disputeMilestone",
  "claimUncontested", "resolveDispute", "withdraw", "getOrder", "claimable", "orderCount", "capOf", "reviewPeriod",
  "gracePeriod", "maxMilestones", "escrowedByAsset", "claimableByAsset",
];
const commonEvents = [
  "OrderCreated", "OrderAccepted", "OrderCancelled", "MilestoneSubmitted", "MilestoneDisputed", "MilestoneSettled",
  "MilestoneReassigned", "OrderMigrated", "MilestoneRefunded", "OrderClosed", "CreditAllocated",
];

const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};
const locate = (candidates, label) => {
  const path = candidates.find((candidate) => existsSync(new URL(candidate, root)));
  if (path === undefined) fail(`Run forge build in contracts/ first (${label} artifact missing).`);
  return path;
};
const load = (path) => JSON.parse(readFileSync(new URL(path, root), "utf8")).abi;
const emit = (path, text) => writeFileSync(new URL(`packages/protocol/src/${path}`, root), text);
const json = (value) => JSON.stringify(value, null, 2);
const shape = (parameters) => parameters.map((parameter) => `${parameter.type}${parameter.components ? `(${shape(parameter.components)})` : ""}`).join(",");
const signature = (item) => `${item.name}(${shape(item.inputs)})`;
const outputsOf = (item) => `(${shape(item.outputs)})`;
const pick = (abi, type, name, label) => {
  const matches = abi.filter((item) => item.type === type && item.name === name);
  if (matches.length === 0) fail(`${type} ${name} is missing from ${label}`);
  if (matches.length > 1) fail(`${type} ${name} is overloaded in ${label}`);
  return matches[0];
};

const v2Source = locate(v2Candidates, "v2");
const v2 = load(v2Source);
emit("abi.ts", `export const escrowAbi = ${json(v2)} as const;\n\nexport const escrowAbiSource = ${JSON.stringify(v2Source)};\n`);
process.stdout.write(`escrowAbi <- ${v2Source} (${v2.length} entries)\n`);

const v3Source = locate(v3Candidates, "v3");
const v3 = load(v3Source);
emit("abi-v3.ts", `export const escrowV3Abi = ${json(v3)} as const;\n\nexport const escrowV3AbiSource = ${JSON.stringify(v3Source)};\n`);
process.stdout.write(`escrowV3Abi <- ${v3Source} (${v3.length} entries)\n`);

const common = [];
for (const name of commonFunctions) {
  const a = pick(v2, "function", name, "v2");
  const b = pick(v3, "function", name, "v3");
  if (toFunctionSelector(signature(a)) !== toFunctionSelector(signature(b))) fail(`function ${name} selector differs between v2 and v3`);
  if (outputsOf(a) !== outputsOf(b)) fail(`function ${name} outputs differ between v2 and v3`);
  common.push(b);
}
for (const name of commonEvents) {
  const a = pick(v2, "event", name, "v2");
  const b = pick(v3, "event", name, "v3");
  if (toEventSelector(signature(a)) !== toEventSelector(signature(b))) fail(`event ${name} topic differs between v2 and v3`);
  common.push(b);
}
const errors = new Map();
for (const item of [...v2, ...v3]) {
  if (item.type === "error" && !errors.has(signature(item))) errors.set(signature(item), item);
}
common.push(...errors.values());
emit("abi-common.ts", `export const escrowCommonAbi = ${json(common)} as const;\n`);
process.stdout.write(`escrowCommonAbi (${commonFunctions.length} functions, ${commonEvents.length} events, ${errors.size} errors)\n`);

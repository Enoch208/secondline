import { existsSync, readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const candidates = [
  "contracts/out/SecondlineEscrowV2.sol/SecondlineEscrowV2.json",
  "contracts/out/ISecondlineEscrowV2.sol/ISecondlineEscrowV2.json",
];
const source = candidates.find((path) => existsSync(new URL(path, root)));
if (source === undefined) {
  process.stderr.write("Run forge build in contracts/ first.\n");
  process.exit(1);
}
const { abi } = JSON.parse(readFileSync(new URL(source, root), "utf8"));
const body = `export const escrowAbi = ${JSON.stringify(abi, null, 2)} as const;\n\nexport const escrowAbiSource = ${JSON.stringify(source)};\n`;
writeFileSync(new URL("packages/protocol/src/abi.ts", root), body);
process.stdout.write(`escrowAbi <- ${source} (${abi.length} entries)\n`);

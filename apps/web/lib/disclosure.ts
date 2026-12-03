import type { EscrowVersion } from "./deployment";
import { durationText } from "./duration";

const intro = "Pilot software, not audited. Gas is paid separately in QIE.";
const outro = "The terms file holds your private scope: share it with the provider directly, never publicly.";
const v2Dispute = "An unreachable resolver can lock a disputed milestone until you and the provider settle mutually.";

function v3Dispute(resolutionSeconds: bigint | null): string {
  const period = resolutionSeconds === null ? "the escrow's resolution period" : durationText(resolutionSeconds);
  return `If the resolver does not rule within ${period} of a dispute, either party can settle that milestone as an even split: the provider gets half, rounded down, and the customer the rest.`;
}

export function fundingDisclosure(version: EscrowVersion, resolutionSeconds: bigint | null): string {
  const dispute = version === "v3" ? v3Dispute(resolutionSeconds) : v2Dispute;
  return `${intro} ${dispute} ${outro}`;
}

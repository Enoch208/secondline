#!/usr/bin/env bash
set -euo pipefail

chain_id="${1:?chain id}"
rpc="${2:?rpc url}"
explorer="${3:?explorer url}"
script_name="${4:?script file name}"
root="$(cd "$(dirname "$0")/.." && pwd)"
run="$root/contracts/broadcast/$script_name/$chain_id/run-latest.json"
[ -f "$run" ] || { echo "No broadcast record at $run" >&2; exit 66; }

create='select(.transactionType=="CREATE" and .contractName=="SecondlineEscrowV3")'
address="$(jq -r ".transactions[] | $create | .contractAddress" "$run" | head -1)"
tx="$(jq -r ".transactions[] | $create | .hash" "$run" | head -1)"
[ -n "$address" ] && [ -n "$tx" ] || { echo "No SecondlineEscrowV3 CREATE in $run" >&2; exit 66; }
receipt="$(cast receipt --rpc-url "$rpc" --json "$tx")"
[ "$(echo "$receipt" | jq -r '.status')" = "0x1" ] || { echo "Deployment receipt is not successful: $tx" >&2; exit 65; }
block="$(cast to-dec "$(echo "$receipt" | jq -r '.blockNumber')")"
deployer="$(echo "$receipt" | jq -r '.from')"
[ "$(cast chain-id --rpc-url "$rpc")" = "$chain_id" ] || { echo "RPC is not chain $chain_id" >&2; exit 65; }
code_hash="$(cast code --rpc-url "$rpc" "$address" | cast keccak)"
view() { cast call --rpc-url "$rpc" "$address" "$@" | awk '{print $1}'; }
token="$(cast to-check-sum-address "$(view 'token()(address)')")"
commit="$(git -C "$root" rev-parse --verify -q HEAD || echo uncommitted)"
checksummed="$(cast to-check-sum-address "$address")"

mkdir -p "$root/deployments"
jq -n \
  --argjson chainId "$chain_id" --arg escrow "$checksummed" --arg tx "$tx" --argjson block "$block" \
  --arg deployer "$deployer" --arg codeHash "$code_hash" --arg commit "$commit" --arg explorer "$explorer" \
  --arg token "$token" \
  --arg nativeCap "$(view 'capOf(address)(uint256)' 0x0000000000000000000000000000000000000000)" \
  --arg tokenCap "$(view 'capOf(address)(uint256)' "$token")" \
  --arg review "$(view 'reviewPeriod()(uint64)')" --arg grace "$(view 'gracePeriod()(uint64)')" \
  --arg resolution "$(view 'resolutionPeriod()(uint64)')" \
  --arg maxMilestones "$(view 'maxMilestones()(uint16)')" --arg recordedAt "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  '{chainId: $chainId, escrow: $escrow, deployTx: $tx, deployBlock: $block, deployer: $deployer,
    runtimeCodeKeccak: $codeHash, commit: $commit, compiler: "solc 0.8.28", evmVersion: "paris", optimizerRuns: 200,
    domainVersion: "3", nativeAsset: "0x0000000000000000000000000000000000000000", nativeCap: $nativeCap,
    token: $token, tokenCap: $tokenCap, reviewPeriodSeconds: $review, gracePeriodSeconds: $grace,
    resolutionPeriodSeconds: $resolution, maxMilestones: $maxMilestones,
    explorer: ($explorer + "/address/" + $escrow), sourceVerified: false, recordedAt: $recordedAt}' \
  > "$root/deployments/$chain_id-v3.json"

cat "$root/deployments/$chain_id-v3.json"
printf '\nNEXT_PUBLIC_CHAIN_ID=%s\nNEXT_PUBLIC_ESCROW_V3_ADDRESS=%s\nNEXT_PUBLIC_ESCROW_V3_BLOCK=%s\n' "$chain_id" "$checksummed" "$block"
if [ "$chain_id" = 31337 ]; then printf 'NEXT_PUBLIC_LOCAL_TOKEN=%s\n' "$token"; fi

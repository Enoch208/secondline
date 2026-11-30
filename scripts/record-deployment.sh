#!/usr/bin/env bash
set -euo pipefail

chain_id="${1:?chain id}"
rpc="${2:?rpc url}"
explorer="${3:?explorer url}"
root="$(cd "$(dirname "$0")/.." && pwd)"
run="$root/contracts/broadcast/Deploy.s.sol/$chain_id/run-latest.json"
[ -f "$run" ] || { echo "No broadcast record at $run" >&2; exit 66; }

address="$(jq -r '.transactions[] | select(.transactionType=="CREATE") | .contractAddress' "$run" | head -1)"
tx="$(jq -r '.transactions[] | select(.transactionType=="CREATE") | .hash' "$run" | head -1)"
receipt="$(cast receipt --rpc-url "$rpc" --json "$tx")"
[ "$(echo "$receipt" | jq -r '.status')" = "0x1" ] || { echo "Deployment receipt is not successful: $tx" >&2; exit 65; }
block="$(cast to-dec "$(echo "$receipt" | jq -r '.blockNumber')")"
deployer="$(echo "$receipt" | jq -r '.from')"
[ "$(cast chain-id --rpc-url "$rpc")" = "$chain_id" ] || { echo "RPC is not chain $chain_id" >&2; exit 65; }
code_hash="$(cast code --rpc-url "$rpc" "$address" | cast keccak)"
view() { cast call --rpc-url "$rpc" "$address" "$@"; }
commit="$(git -C "$root" rev-parse --verify -q HEAD || echo uncommitted)"

mkdir -p "$root/deployments"
jq -n \
  --argjson chainId "$chain_id" --arg escrow "$(cast to-check-sum-address "$address")" --arg tx "$tx" --argjson block "$block" \
  --arg deployer "$deployer" --arg codeHash "$code_hash" --arg commit "$commit" --arg explorer "$explorer" \
  --arg nativeCap "$(view 'capOf(address)(uint256)' 0x0000000000000000000000000000000000000000 | awk '{print $1}')" \
  --arg review "$(view 'reviewPeriod()(uint64)')" --arg grace "$(view 'gracePeriod()(uint64)')" \
  --arg maxMilestones "$(view 'maxMilestones()(uint16)')" --arg recordedAt "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  '{chainId: $chainId, escrow: $escrow, deployTx: $tx, deployBlock: $block, deployer: $deployer,
    runtimeCodeKeccak: $codeHash, commit: $commit, compiler: "solc 0.8.28", evmVersion: "paris", optimizerRuns: 200,
    nativeAsset: "0x0000000000000000000000000000000000000000", nativeCap: $nativeCap, token: null,
    reviewPeriodSeconds: $review, gracePeriodSeconds: $grace, maxMilestones: $maxMilestones,
    explorer: ($explorer + "/address/" + $escrow), sourceVerified: false, recordedAt: $recordedAt}' \
  > "$root/deployments/$chain_id.json"

cat "$root/deployments/$chain_id.json"
printf '\nNEXT_PUBLIC_CHAIN_ID=%s\nNEXT_PUBLIC_ESCROW_ADDRESS=%s\nNEXT_PUBLIC_DEPLOYMENT_BLOCK=%s\n' "$chain_id" "$(cast to-check-sum-address "$address")" "$block"

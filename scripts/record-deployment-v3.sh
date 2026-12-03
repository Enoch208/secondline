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
view() {
  local out
  out="$(cast call --rpc-url "$rpc" "$address" "$@")" || { echo "Reading $1 from $address failed" >&2; exit 65; }
  out="$(echo "$out" | awk '{print $1}')"
  [ -n "$out" ] || { echo "Reading $1 from $address returned nothing" >&2; exit 65; }
  echo "$out"
}
zero=0x0000000000000000000000000000000000000000
token="$(cast to-check-sum-address "$(view 'token()(address)')")"
native_cap="$(view 'capOf(address)(uint256)' "$zero")"
token_cap="$(view 'capOf(address)(uint256)' "$token")"
review="$(view 'reviewPeriod()(uint64)')"
grace="$(view 'gracePeriod()(uint64)')"
resolution="$(view 'resolutionPeriod()(uint64)')"
max_milestones="$(view 'maxMilestones()(uint16)')"
domain="$(view 'domainSeparator()(bytes32)')"
checksummed="$(cast to-check-sum-address "$address")"
domain_type="$(cast keccak 'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)')"
expected_domain="$(cast keccak "$(cast abi-encode 'f(bytes32,bytes32,bytes32,uint256,address)' \
  "$domain_type" "$(cast keccak SECONDLINE)" "$(cast keccak 3)" "$chain_id" "$checksummed")")"
[ "$domain" = "$expected_domain" ] || { echo "On-chain domainSeparator $domain is not the v3 domain $expected_domain" >&2; exit 65; }
commit="$(git -C "$root" rev-parse --verify -q HEAD || echo uncommitted)"

mkdir -p "$root/deployments"
jq -n \
  --argjson chainId "$chain_id" --arg escrow "$checksummed" --arg tx "$tx" --argjson block "$block" \
  --arg deployer "$deployer" --arg codeHash "$code_hash" --arg commit "$commit" --arg explorer "$explorer" \
  --arg token "$token" --arg nativeCap "$native_cap" --arg tokenCap "$token_cap" \
  --arg review "$review" --arg grace "$grace" --arg resolution "$resolution" \
  --arg maxMilestones "$max_milestones" --arg recordedAt "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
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

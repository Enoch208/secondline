#!/usr/bin/env bash
set -euo pipefail

chain_id="${1:?chain id}"
root="$(cd "$(dirname "$0")/.." && pwd)"
record="$root/deployments/$chain_id-v3.json"
address="$(jq -r .escrow "$record")"
explorer="$(jq -r .explorer "$record" | sed 's#/address/.*##')"
args="$(cast abi-encode 'constructor(address,uint256,uint256,uint64,uint64,uint64)' "$(jq -r .token "$record")" \
  "$(jq -r .nativeCap "$record")" "$(jq -r .tokenCap "$record")" "$(jq -r .reviewPeriodSeconds "$record")" \
  "$(jq -r .gracePeriodSeconds "$record")" "$(jq -r .resolutionPeriodSeconds "$record")")"

cd "$root/contracts"
forge verify-contract "$address" src/v3/SecondlineEscrowV3.sol:SecondlineEscrowV3 \
  --chain-id "$chain_id" --verifier blockscout --verifier-url "$explorer/api/" \
  --constructor-args "$args" --compiler-version 0.8.28 --watch

verified=false
for _ in 1 2 3 4 5 6; do
  response="$(curl -fsS --max-time 20 "$explorer/api/v2/smart-contracts/$address" || echo '{}')"
  flag="$(echo "$response" | jq -r '.is_verified // false')"
  if [ "$flag" = true ]; then verified=true; break; fi
  sleep 5
done
[ "$verified" = true ] || { echo "Explorer $explorer does not report $address as verified; sourceVerified stays false" >&2; exit 65; }
jq '.sourceVerified = true' "$record" > "$record.tmp" && mv "$record.tmp" "$record"

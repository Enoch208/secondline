#!/usr/bin/env bash
set -euo pipefail

chain_id="${1:?chain id}"
root="$(cd "$(dirname "$0")/.." && pwd)"
record="$root/deployments/$chain_id.json"
address="$(jq -r .escrow "$record")"
explorer="$(jq -r .explorer "$record" | sed 's#/address/.*##')"
args="$(cast abi-encode 'constructor(address,uint256,uint256,uint64,uint64)' 0x0000000000000000000000000000000000000000 \
  "$(jq -r .nativeCap "$record")" 0 "$(jq -r .reviewPeriodSeconds "$record")" "$(jq -r .gracePeriodSeconds "$record")")"

cd "$root/contracts"
forge verify-contract "$address" src/SecondlineEscrowV2.sol:SecondlineEscrowV2 \
  --chain-id "$chain_id" --verifier blockscout --verifier-url "$explorer/api/" \
  --constructor-args "$args" --compiler-version 0.8.28 --watch
jq '.sourceVerified = true' "$record" > "$record.tmp" && mv "$record.tmp" "$record"

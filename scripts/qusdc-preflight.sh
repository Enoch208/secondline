#!/usr/bin/env bash
set -euo pipefail

mode="${1:?usage: scripts/qusdc-preflight.sh reads <recipient> | transfer <recipient> <txHash> <units>}"
recipient="${2:?recipient address}"
root="$(cd "$(dirname "$0")/.." && pwd)"
rpc="${QIE_RPC_URL:-https://rpc1mainnet.qie.digital}"
token=0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5
deployer=0xdAf61AC082f7fd26fCcd0f949ce386a0B11ce763
slot=0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc
listing=https://qiedex.qie.digital/official-token-contract-addresses-qie-network.md
transfer_topic=0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef
record="$root/deployments/1990-qusdc-preflight.json"
trap 'rm -f "$record.tmp"' EXIT

fail() { echo "$1" >&2; exit 65; }
lower() { printf '%s' "$1" | tr '[:upper:]' '[:lower:]'; }
number() { awk '{print $1}'; }

[[ "$recipient" =~ ^0x[0-9a-fA-F]{40}$ ]] || fail "recipient must be a 0x address"
case "$mode" in
  reads) [ "$#" -eq 2 ] || fail "usage: scripts/qusdc-preflight.sh reads <recipient>" ;;
  transfer)
    [ "$#" -eq 4 ] || fail "usage: scripts/qusdc-preflight.sh transfer <recipient> <txHash> <units>"
    tx="$3"
    units="$4"
    [[ "$tx" =~ ^0x[0-9a-fA-F]{64}$ ]] || fail "txHash must be 0x followed by 64 hex characters"
    [[ "$units" =~ ^[1-9][0-9]*$ ]] || fail "units must be a positive integer without leading zeros"
    ;;
  *) fail "unknown mode: $mode" ;;
esac

[ "$(cast chain-id --rpc-url "$rpc")" = 1990 ] || fail "RPC $rpc is not chain 1990"

if [ "$mode" = reads ]; then
  if [ -f "$record" ] && [ "$(jq -r '.transfer != null' "$record")" = true ]; then
    fail "$record already holds a recorded transfer; refusing to overwrite it"
  fi
  balance="$(cast call --rpc-url "$rpc" "$token" "balanceOf(address)(uint256)" "$recipient" | number)"
  code="$(cast code --rpc-url "$rpc" "$token")"
  [ "$code" != 0x ] || fail "no code at $token"
  code_keccak="$(cast keccak "$code")"
  slot_value="$(cast storage --rpc-url "$rpc" "$token" "$slot")"
  [ "$(cast to-dec "$slot_value")" = 0 ] && slot_empty=true || slot_empty=false
  symbol="$(cast call --rpc-url "$rpc" "$token" "symbol()(string)" | tr -d '"')"
  decimals="$(cast call --rpc-url "$rpc" "$token" "decimals()(uint8)" | number)"
  supply="$(cast call --rpc-url "$rpc" "$token" "totalSupply()(uint256)" | number)"
  allowance="$(cast call --rpc-url "$rpc" "$token" "allowance(address,address)(uint256)" "$recipient" "$deployer" | number)"
  [ "$symbol" = QUSDC ] || fail "symbol is $symbol, expected QUSDC"
  [ "$decimals" = 6 ] || fail "decimals is $decimals, expected 6"
  [[ "$supply" =~ ^[0-9]+$ ]] && [ "$supply" != 0 ] || fail "totalSupply is not above zero"
  [ "$slot_empty" = true ] || fail "EIP-1967 implementation slot is set: $slot_value"
  [ "$balance" = 0 ] || fail "recipient already holds $balance units; the exact-receipt check needs zero"
  [ "$allowance" = 0 ] || fail "recipient allowance to the deployer is $allowance, expected 0"
  page="$(curl -fsSL "$listing")"
  grep -qi "$token" <<<"$page" || fail "$token is not in the official listing $listing"
  now="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  mkdir -p "$root/deployments"
  jq -n --arg token "$token" --arg symbol "$symbol" --argjson decimals "$decimals" --arg codeKeccak "$code_keccak" \
    --argjson slotEmpty "$slot_empty" --arg supply "$supply" --arg listing "$listing" --arg now "$now" --arg recipient "$recipient" \
    '{chainId: 1990, token: $token, symbol: $symbol, decimals: $decimals, codeKeccak: $codeKeccak,
      proxyImplementationSlotEmpty: $slotEmpty, totalSupply: $supply, listingUrl: $listing, checkedAt: $now,
      recipient: $recipient, transfer: null, passed: false, recordedAt: $now}' > "$record.tmp"
  mv "$record.tmp" "$record"
  cat "$record"
  exit 0
fi

[ -f "$record" ] || fail "no preflight record at $record; run reads first"
[ "$(lower "$(jq -r .recipient "$record")")" = "$(lower "$recipient")" ] || fail "record recipient differs from $recipient"
[ "$(jq -r .chainId "$record")" = 1990 ] || fail "record chain id is not 1990"
[ "$(jq -r .symbol "$record")" = QUSDC ] || fail "record symbol is not QUSDC"
[ "$(jq -r .decimals "$record")" = 6 ] || fail "record decimals is not 6"
[ "$(jq -r .proxyImplementationSlotEmpty "$record")" = true ] || fail "record shows a proxy implementation slot"
[ "$(jq -r '.totalSupply | tonumber > 0' "$record")" = true ] || fail "record total supply is not above zero"

receipt="$(cast rpc --rpc-url "$rpc" eth_getTransactionReceipt "$tx")"
[ "$receipt" != null ] || fail "no receipt for $tx yet"
[ "$(jq -r .status <<<"$receipt")" = 0x1 ] || [ "$(jq -r .status <<<"$receipt")" = 1 ] || fail "transaction $tx did not succeed"
matches="$(jq -c --arg token "$(lower "$token")" --arg topic "$transfer_topic" \
  '[.logs[] | select((.address | ascii_downcase) == $token and (.topics[0] | ascii_downcase) == $topic)]' <<<"$receipt")"
[ "$(jq length <<<"$matches")" = 1 ] || fail "expected exactly one QUSDC Transfer log, found $(jq length <<<"$matches")"
to="0x$(jq -r '.[0].topics[2]' <<<"$matches" | tail -c 41)"
value="$(cast to-dec "$(jq -r '.[0].data' <<<"$matches")")"
[ "$(lower "$to")" = "$(lower "$recipient")" ] || fail "Transfer went to $to, not $recipient"
[ "$value" = "$units" ] || fail "Transfer value is $value, expected $units"
balance="$(cast call --rpc-url "$rpc" "$token" "balanceOf(address)(uint256)" "$recipient" | number)"
[ "$balance" = "$units" ] || fail "recipient balance is $balance, expected $units"

now="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
jq --arg tx "$tx" --arg units "$units" --arg balance "$balance" --arg now "$now" \
  '.transfer = {tx: $tx, units: $units, balanceAfter: $balance} | .passed = true | .recordedAt = $now' "$record" > "$record.tmp"
mv "$record.tmp" "$record"
cat "$record"

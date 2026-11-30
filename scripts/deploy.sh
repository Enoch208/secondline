#!/usr/bin/env bash
set -euo pipefail

network="${1:?usage: scripts/deploy.sh testnet|mainnet}"
case "$network" in
  testnet) chain_id=1983; rpc=https://rpc1testnet.qie.digital; explorer=https://testnet.qie.digital; cap="${SECONDLINE_NATIVE_CAP:-100000000000000000000}" ;;
  mainnet) chain_id=1990; rpc=https://rpc1mainnet.qie.digital; explorer=https://mainnet.qie.digital; cap="${SECONDLINE_NATIVE_CAP:?mainnet needs an explicit SECONDLINE_NATIVE_CAP in wei}" ;;
  *) echo "Unknown network: $network" >&2; exit 64 ;;
esac
account="${SECONDLINE_ACCOUNT:?set SECONDLINE_ACCOUNT to a cast keystore account name}"
sender="${SECONDLINE_SENDER:?set SECONDLINE_SENDER to the keystore address}"
root="$(cd "$(dirname "$0")/.." && pwd)"

[ "$(cast chain-id --rpc-url "$rpc")" = "$chain_id" ] || { echo "RPC $rpc is not chain $chain_id" >&2; exit 65; }
balance="$(cast balance --rpc-url "$rpc" "$sender")"
[ "$balance" != "0" ] || { echo "$sender has no QIE on $network. Fund it first." >&2; exit 65; }
printf 'Deploying to %s (chain %s) from %s, balance %s wei, per-order cap %s wei\n' "$network" "$chain_id" "$sender" "$balance" "$cap"

cd "$root/contracts"
forge build
SECONDLINE_NATIVE_CAP="$cap" forge script script/Deploy.s.sol \
  --rpc-url "$rpc" --account "$account" --sender "$sender" --broadcast --slow

"$root/scripts/record-deployment.sh" "$chain_id" "$rpc" "$explorer"

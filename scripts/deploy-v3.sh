#!/usr/bin/env bash
set -euo pipefail

network="${1:?usage: scripts/deploy-v3.sh mainnet|local}"
root="$(cd "$(dirname "$0")/.." && pwd)"
case "$network" in
  mainnet) chain_id=1990; rpc=https://rpc1mainnet.qie.digital; explorer=https://mainnet.qie.digital ;;
  local) chain_id=31337; rpc=http://127.0.0.1:8545; explorer=http://127.0.0.1:8545 ;;
  *) echo "Unknown network: $network" >&2; exit 64 ;;
esac

if [ "$network" = mainnet ]; then
  unset ETH_PASSWORD ETH_KEYSTORE
  dirty="$(git -C "$root" status --porcelain --untracked-files=no)"
  [ -z "$dirty" ] || { printf 'Refusing to deploy to mainnet with uncommitted changes to tracked files:\n%s\n' "$dirty" >&2; exit 65; }
  account="${SECONDLINE_ACCOUNT:?set SECONDLINE_ACCOUNT to a cast keystore account name}"
  sender="${SECONDLINE_SENDER:?set SECONDLINE_SENDER to the keystore address}"
fi

[ "$(cast chain-id --rpc-url "$rpc")" = "$chain_id" ] || { echo "RPC $rpc is not chain $chain_id" >&2; exit 65; }
cd "$root/contracts"
forge build

if [ "$network" = mainnet ]; then
  balance="$(cast balance --rpc-url "$rpc" "$sender")"
  [ "$balance" != "0" ] || { echo "$sender has no QIE on mainnet. Fund it first." >&2; exit 65; }
  export SECONDLINE_TOKEN=0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5
  export SECONDLINE_TOKEN_CAP=500000000
  export SECONDLINE_NATIVE_CAP=100000000000000000000
  export SECONDLINE_REVIEW_PERIOD=172800
  export SECONDLINE_GRACE_PERIOD=86400
  export SECONDLINE_RESOLUTION_PERIOD=1209600
  printf 'Deploying SecondlineEscrowV3 to mainnet (chain %s) from %s, balance %s wei\n' "$chain_id" "$sender" "$balance"
  printf 'token %s, token cap %s units, native cap %s wei, review %ss, grace %ss, resolution %ss\n' \
    "$SECONDLINE_TOKEN" "$SECONDLINE_TOKEN_CAP" "$SECONDLINE_NATIVE_CAP" "$SECONDLINE_REVIEW_PERIOD" "$SECONDLINE_GRACE_PERIOD" "$SECONDLINE_RESOLUTION_PERIOD"
  forge script script/DeployV3.s.sol \
    --rpc-url "$rpc" --account "$account" --sender "$sender" --broadcast --slow
  script_name=DeployV3.s.sol
else
  key=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
  sender="$(cast wallet address --private-key "$key")"
  printf 'Deploying a mock token and SecondlineEscrowV3 to local anvil (chain %s) from %s\n' "$chain_id" "$sender"
  forge script script/DeployLocalV3.s.sol \
    --rpc-url "$rpc" --private-key "$key" --sender "$sender" --broadcast --slow
  script_name=DeployLocalV3.s.sol
fi

"$root/scripts/record-deployment-v3.sh" "$chain_id" "$rpc" "$explorer" "$script_name"

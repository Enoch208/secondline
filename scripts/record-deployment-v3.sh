#!/usr/bin/env bash
set -euo pipefail

chain_id="${1:?chain id}"
rpc="${2:?rpc url}"
explorer="${3:?explorer url}"
script_name="${4:?script file name}"
root="$(cd "$(dirname "$0")/.." && pwd)"
dirty="$(git -C "$root" status --porcelain --untracked-files=no)"
[ -z "$dirty" ] || { printf 'Tracked files have uncommitted changes, so the commit would not describe the deployed source:\n%s\n' "$dirty" >&2; exit 65; }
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
onchain_code="$(cast code --rpc-url "$rpc" "$address")"
code_hash="$(echo "$onchain_code" | cast keccak)"
cd "$root/contracts"
forge build --quiet
config="$(forge config --json)"
compiler_version="$(echo "$config" | jq -r '.solc_version // .solc // empty')"
evm_version="$(echo "$config" | jq -r '.evm_version // empty')"
optimizer_runs="$(echo "$config" | jq -r '.optimizer_runs // empty')"
[[ "$compiler_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Forge config has no pinned solc version: $compiler_version" >&2; exit 65; }
[ -n "$evm_version" ] || { echo "Forge config has no evm_version" >&2; exit 65; }
[[ "$optimizer_runs" =~ ^[0-9]+$ ]] || { echo "Forge config has no optimizer_runs: $optimizer_runs" >&2; exit 65; }
target=src/v3/SecondlineEscrowV3.sol:SecondlineEscrowV3
local_code="$(forge inspect "$target" deployedBytecode)"
artifact="$root/contracts/out/SecondlineEscrowV3.sol/SecondlineEscrowV3.json"
immutables="$(jq -c '.deployedBytecode.immutableReferences' "$artifact")"
[ -n "$local_code" ] && [ -n "$immutables" ] && [ "$immutables" != null ] || { echo "No deployedBytecode in $artifact" >&2; exit 66; }
if ! node -e '
const [chain, local, refs] = process.argv.slice(1);
const strip = (h) => Buffer.from(h.replace(/^0x/, ""), "hex");
const a = strip(chain);
const b = strip(local);
if (a.length !== b.length) process.exit(1);
for (const list of Object.values(JSON.parse(refs))) {
  for (const { start, length } of list) {
    a.fill(0, start, start + length);
    b.fill(0, start, start + length);
  }
}
process.exit(a.equals(b) ? 0 : 1);
' "$onchain_code" "$local_code" "$immutables"; then
  echo "On-chain runtime code at $address does not match the local build of $target (immutables masked)" >&2
  exit 65
fi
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
commit="$(git -C "$root" rev-parse HEAD)"

mkdir -p "$root/deployments"
jq -n \
  --argjson chainId "$chain_id" --arg escrow "$checksummed" --arg tx "$tx" --argjson block "$block" \
  --arg deployer "$deployer" --arg codeHash "$code_hash" --arg commit "$commit" --arg explorer "$explorer" \
  --arg token "$token" --arg nativeCap "$native_cap" --arg tokenCap "$token_cap" \
  --arg review "$review" --arg grace "$grace" --arg resolution "$resolution" \
  --arg maxMilestones "$max_milestones" \
  --arg compiler "solc $compiler_version" --arg evmVersion "$evm_version" --argjson optimizerRuns "$optimizer_runs" --arg recordedAt "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  '{chainId: $chainId, escrow: $escrow, deployTx: $tx, deployBlock: $block, deployer: $deployer,
    runtimeCodeKeccak: $codeHash, commit: $commit, compiler: $compiler, evmVersion: $evmVersion, optimizerRuns: $optimizerRuns,
    runtimeCodeMatchesBuild: true,
    domainVersion: "3", nativeAsset: "0x0000000000000000000000000000000000000000", nativeCap: $nativeCap,
    token: $token, tokenCap: $tokenCap, reviewPeriodSeconds: $review, gracePeriodSeconds: $grace,
    resolutionPeriodSeconds: $resolution, maxMilestones: $maxMilestones,
    explorer: ($explorer + "/address/" + $escrow), sourceVerified: false, recordedAt: $recordedAt}' \
  > "$root/deployments/$chain_id-v3.json"

cat "$root/deployments/$chain_id-v3.json"
printf '\nNEXT_PUBLIC_CHAIN_ID=%s\nNEXT_PUBLIC_ESCROW_V3_ADDRESS=%s\nNEXT_PUBLIC_ESCROW_V3_BLOCK=%s\n' "$chain_id" "$checksummed" "$block"
if [ "$chain_id" = 31337 ]; then printf 'NEXT_PUBLIC_LOCAL_TOKEN=%s\n' "$token"; fi

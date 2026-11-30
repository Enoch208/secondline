# Reproduce

Every command below runs from the repository root unless a `cd` is shown.

## Requirements

- Node.js 24.14 or newer within major version 24
- pnpm 10.33.0 (`corepack enable && corepack prepare pnpm@10.33.0 --activate`)
- Foundry 1.5.1 (`foundryup --install v1.5.1`), which provides `forge`, `cast` and `anvil`
- `jq`

## Install

```bash
pnpm install --frozen-lockfile
```

Contract dependencies (OpenZeppelin Contracts 5.6.1, forge-std 1.15.0) are vendored in `contracts/lib`, so no `forge install` step is needed.

## Run the tests

```bash
cd contracts && forge test
```

Unit, fuzz (1,000 runs) and invariant (1,000 runs, depth 64, failing on any revert) tests.

```bash
pnpm test
```

Protocol package tests and the web app's action-rule tests.

```bash
pnpm typecheck
```

```bash
pnpm build
```

After changing the contract, regenerate the TypeScript ABI from the build output:

```bash
pnpm abi
```

## Local chain end to end

Start a local chain in its own terminal:

```bash
anvil --port 8545 --chain-id 31337
```

Deploy with short review and grace periods. The key below is Anvil's publicly known development key; never use it on any other chain.

```bash
cd contracts && SECONDLINE_NATIVE_CAP=1000000000000000000000 SECONDLINE_REVIEW_PERIOD=300 SECONDLINE_GRACE_PERIOD=120 forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 --broadcast
```

Read the deployed address:

```bash
jq -r '.transactions[0].contractAddress' contracts/broadcast/Deploy.s.sol/31337/run-latest.json
```

Run the handoff scenario against it (delegation with both signatures, refused delegation without consent, overdue recovery with a local time warp, withdrawal):

```bash
SECONDLINE_E2E_ESCROW=<address> pnpm --filter @secondline/protocol e2e
```

The suite reads time as the later of the latest block and the wall clock, so an idle Anvil needs no manual mining.

## Run the web app against the local chain

Create `apps/web/.env.local` (it is not tracked):

```text
NEXT_PUBLIC_CHAIN_ID=31337
NEXT_PUBLIC_ESCROW_ADDRESS=<address>
NEXT_PUBLIC_DEPLOYMENT_BLOCK=1
```

```bash
pnpm dev
```

The app runs at http://localhost:5220. To sign transactions, add the network (chain 31337, RPC `http://127.0.0.1:8545`) to a browser wallet and import one of Anvil's development accounts. Without `NEXT_PUBLIC_ESCROW_ADDRESS`, the app targets QIE Mainnet and disables every write.

## Deploy to QIE Testnet or Mainnet

Deployments use a Foundry keystore, so the private key is never typed into a command. Create a new one (you choose the password at the prompt):

```bash
cast wallet new ~/.foundry/keystores secondline-testnet
```

Or import an existing key interactively:

```bash
cast wallet import secondline-testnet --interactive
```

Fund the address. On testnet, the faucet at https://www.qie.digital/faucet gives 2 test QIE per wallet every 24 hours. Then deploy:

```bash
SECONDLINE_ACCOUNT=secondline-testnet SECONDLINE_SENDER=<keystore address> pnpm deploy:testnet
```

For mainnet, the per-order cap in wei is required, and the script refuses review and grace periods other than 48 and 24 hours:

```bash
SECONDLINE_ACCOUNT=<keystore name> SECONDLINE_SENDER=<keystore address> SECONDLINE_NATIVE_CAP=<cap in wei> pnpm deploy:mainnet
```

`scripts/deploy.sh` checks the RPC's chain ID and the sender's balance, broadcasts `contracts/script/Deploy.s.sol`, then `scripts/record-deployment.sh` writes `deployments/<chainId>.json` from on-chain reads (address, deploy transaction, block, runtime code hash, caps, periods, commit) and prints the three `NEXT_PUBLIC_*` values for the web app.

Verify the source on the QIE Blockscout explorer:

```bash
pnpm verify:source 1983
```

Use `1990` for mainnet.

## Smoke test on a public chain

The smoke test runs the delegation path with 0.01 QIE: create and fund, accept, submit and approve the first milestone, replacement quote, outgoing consent, migrate, replacement submits, approve, withdraw. It records every transaction hash. It never warps time.

It needs four throwaway wallets in a JSON file **outside the repository** with permissions `0600`:

```json
{ "customer": "0x…", "providerA": "0x…", "resolver": "0x…", "providerB": "0x…" }
```

Each value is a 32-byte private key. Only the customer needs funds (about 0.05 QIE); it tops up both providers for gas, and the resolver signs nothing. Then:

```bash
SECONDLINE_E2E_CHAIN=1983 SECONDLINE_E2E_ESCROW=<escrow address> SECONDLINE_E2E_ACTORS=$HOME/.secondline/testnet-actors.json SECONDLINE_SMOKE_RECORD=deployments/1983-smoke.json pnpm smoke
```

Use `SECONDLINE_E2E_CHAIN=1990` and `deployments/1990-smoke.json` on mainnet. Transactions between these wallets are a demonstration and must never be counted as customer usage.

# SECONDLINE

**Keep the order. Change the provider.**

Milestone escrow on QIE where unfinished work can move to a new provider without opening a new order, reversing accepted payments or paying any milestone twice.

**Live on QIE Mainnet:** app at [secondline-two.vercel.app](https://secondline-two.vercel.app), escrow [`0x0877…D527`](https://mainnet.qie.digital/address/0x087780141702e87917bC1606dbEa341654a7D527) (source verified), a completed handoff order at [/orders/2](https://secondline-two.vercel.app/orders/2), deployment evidence at [/proof](https://secondline-two.vercel.app/proof).

> **Pilot software. Not audited.** Deposits are capped per order by an immutable contract setting. There is no protocol fee, no owner, no admin key and no upgrade path.

## The problem

Invoices and ordinary escrow move money between two parties, but they do not carry the state of a job. When a provider steps away, the customer has to reconcile what was paid, recover access, renegotiate the rest and start a new agreement with someone else. Agencies hand work to specialists through chats and spreadsheets that nothing enforces. SECONDLINE keeps one order with one identity and lets the unfinished part of it change hands under signed, checkable rules.

## How a handoff works

1. The customer funds an order as priced milestones (up to 16) in native QIE. The named provider accepts on chain before work starts; until then the customer can cancel and recover everything.
2. The assigned provider submits a milestone with a hash of privately delivered evidence. The customer approves or disputes within the review window; if the customer stays silent, the provider can claim after it.
3. The customer exports a private handoff package. The replacement verifies it locally and signs an EIP-712 quote that binds the order revision, asset, terms hash, package digest, exact milestone snapshot and an expiry.
4. Before the overdue cutoff (due date plus grace) the outgoing provider must co-sign the same quote. After the cutoff the customer can recover the work without that signature.
5. The customer executes `migrate`. In one transaction the selected open milestones get the new assignee, budget and deadline, any savings become a withdrawable credit for the customer, and the revision increases. Accepted, submitted and disputed milestones never move.

All allocations are pull credits. Funds leave the contract only through `withdraw`, called by the recipient.

## For judges

| Claim | Where to check |
|---|---|
| Unfinished work moves; the order ID and earlier settlements stay | `test_earlyMigrationWithBothSignatures`, `test_demoScenarioOverdueRecovery` in `contracts/test/EscrowMigration.t.sol` |
| Delivered or disputed work cannot be moved away | `test_nonOpenMilestonesCannotMigrate` (`EscrowMigration.t.sol`), `test_refundRejectsNonCustomerAndSubmittedWork` (`EscrowRefund.t.sol`) |
| Outgoing provider must consent before the cutoff, not after | `test_beforeCutoffWithoutOutgoingConsentReverts`, `test_mixedCutoffBatchRequiresOutgoingSignature` |
| Stale, replayed, cross-chain or tampered quotes revert | `contracts/test/EscrowMigrationAuth.t.sol` (12 tests) |
| Signatures made in the browser verify in Solidity | `test_digestMatchesIndependentEip712Encoder` (`EscrowSafety.t.sol`); `packages/protocol/e2e/scenario.e2e.ts` signs with viem against a deployed contract |
| Every unit is conserved | `invariant_orderFundsConserved`, `invariant_assetSolvency` (`contracts/test/invariant/EscrowInvariant.t.sol`) |
| A resolver can only split a disputed milestone | `test_resolverCannotTouchUndisputedOrUnrelatedOrders`, `invariant_resolverNeverCredited` |
| A credit is paid once, even under reentrancy | `test_reentrantWithdrawPaysOnce`, `testFuzz_withdrawPaysExactlyOnce` |
| Mainnet cannot be deployed with short review or grace periods | `test_mainnetRejectsShortPeriods` (`contracts/test/Deploy.t.sol`) |
| Reproduce everything | [REPRODUCE.md](REPRODUCE.md) |
| Threats and limits | [THREAT_MODEL.md](THREAT_MODEL.md) |

## Enforced on chain, and not

**Enforced by `SecondlineEscrowV2`:** exact funding; only the named provider accepts, and only before the acceptance deadline; only the assignee submits, and only before due date plus grace; dispute only inside the review window; claim only after it; migration only of open milestones held by the outgoing provider, with budgets that can only go down; both signatures before the cutoff; revision, expiry, chain and contract binding on every signed authorization; one settlement per milestone; resolver confined to the disputed amount; withdrawals by the recipient only.

**Not enforced, and not claimed:**
- A matching hash proves the exact bytes of a package, not the quality, completeness, authorship or legal transfer of the work.
- Private files stay off chain. The app cannot grant, enforce or revoke access to them.
- An unreachable resolver can lock a disputed milestone until both parties settle mutually.
- A signed quote stays usable until it expires or the order revision changes.
- Scope is fixed per order. A replacement cannot raise a budget; more work needs a new order.

## Architecture

```text
Browser (Next.js, wagmi, viem)         every write signed in the participant's wallet
  |  private terms, evidence and handoff files exchanged directly between participants
  v
QIE Wallet / EIP-1193 wallet  -->  QIE RPC (chain 1990, failover across rpc1-rpc5)
  v
SecondlineEscrowV2 (immutable, no owner)
  orders and milestones · EIP-712 checks · pull credits · disputes · events -> history
```

| Path | What it is |
|---|---|
| `contracts/` | Foundry project. `SecondlineEscrowV2` and its parts (`SecondlineLedger`, `SecondlineSignatures`, `SecondlineMigration`, `SecondlineSettlement`), tests, deploy script. Solidity 0.8.28, EVM target `paris`, OpenZeppelin 5.6.1. |
| `packages/protocol/` | Shared TypeScript: QIE chain config, ABI generated from the build (`pnpm abi`), EIP-712 types, RFC 8785 canonical JSON commitments, schemas for terms, evidence, handoff packages, signed quotes and settlements. |
| `apps/web/` | Next.js app. Reads authoritative state from the contract and reconstructs history from events in bounded block ranges. |
| `scripts/` | `deploy.sh`, `record-deployment.sh`, `verify-source.sh`, `abi.mjs`. |
| `deployments/` | One JSON record per chain, written from on-chain reads after a deploy. |

## Routes

| Route | Purpose |
|---|---|
| `/` | What SECONDLINE does and does not do |
| `/orders` | Orders where the connected wallet is customer, original provider or replacement; lookup by ID |
| `/orders/new` | Participants, milestones and scope, review, download the private terms package, fund |
| `/orders/[id]` | Balances, milestones with role-specific actions, withdraw, event history with explorer links |
| `/orders/[id]/handoff` | Package (customer), quote (replacement), consent (outgoing provider), execute (customer) |
| `/orders/[id]/dispute/[milestoneId]` | Resolver split, or provider-signed mutual settlement executed by the customer |
| `/proof` | Deployment, tested properties, pilot usage and limits |

Actions shown depend on the connected address and current chain state; the contract enforces the same rules independently. With no deployment configured, every write is disabled and the page says why.

## QIE integration

- QIE Mainnet chain ID 1990 and Testnet 1983, both confirmed with `eth_chainId` on 2026-11-30. Mainnet RPCs `rpc1`–`rpc5mainnet.qie.digital` and testnet `rpc1`–`rpc5testnet.qie.digital` answered with the expected chain ID and are used as read failover.
- Explorers at `mainnet.qie.digital` and `testnet.qie.digital` run Blockscout; `scripts/verify-source.sh` submits source there.
- Wallets: QIE Wallet through EIP-6963 discovery (`rdns` `me.qiewallet`), a `window.qie` fallback, and any other injected EIP-1193 wallet. The app switches or refuses the wrong chain before any write.
- Native QIE only. **QUSDC is not enabled** and **QIE ID name resolution is not integrated.**
- Gas, measured on mainnet: one `eth_estimateGas` answer came from a state older than the deployment and returned 21,204, intrinsic gas only, so that transaction ran out of gas. The same estimate against the latest block returns 63,118. Every smoke transaction was charged exactly half of its gas limit, so limits should be close to the real need. The smoke script sets explicit limits.

## Deployment

**QIE Mainnet (chain 1990)**, deployed 2026-11-30 and recorded from on-chain reads in [`deployments/1990.json`](deployments/1990.json):

| | |
|---|---|
| Escrow | [`0x087780141702e87917bC1606dbEa341654a7D527`](https://mainnet.qie.digital/address/0x087780141702e87917bC1606dbEa341654a7D527) |
| Deploy transaction | [`0x390d62d2…d836b9cb`](https://mainnet.qie.digital/tx/0x390d62d2c1f9e846764f6325f586ec1dafbb126280bd023dce94ebbed836b9cb), block 12287292, 3,446,426 gas |
| Source | Verified on the QIE Blockscout explorer. It reports a partial match because the build omits the metadata hash (`bytecode_hash = "none"`, `cbor_metadata = false`); the bytecode and constructor arguments match. |
| Per-order cap | 100 QIE, native QIE only (QUSDC cap 0) |
| Review / grace | 48 hours / 24 hours |
| Source commit | `be84f6d` |

Read back on chain after the deploy: `reviewPeriod` 172800, `gracePeriod` 86400, `capOf(0x0)` 100 QIE, `maxMilestones` 16, and `domainSeparator` equal to an independently computed EIP-712 domain for `SECONDLINE` / `2` / 1990 / this address.

**Mainnet smoke test**, recorded in [`deployments/1990-smoke.json`](deployments/1990-smoke.json): internal test wallets ran the delegation path on order 2 in 8 transactions (blocks 12287589 to 12287600). Steps: create and fund 0.01 QIE, accept, submit and approve the first milestone, hand the second milestone to a replacement with both signatures at a lower budget, replacement submits, approve, withdraw. The order closed with 0.009 QIE allocated to providers and 0.001 QIE refunded to the customer. Order 1 is an earlier attempt that stopped when its accept transaction ran out of gas (see QIE integration); its 0.01 QIE stays escrowed until the test customer cancels it. Both orders are demonstrations between internal wallets, not usage.

**QIE Testnet:** not deployed.

The mainnet deploy script refuses review and grace periods other than 48 hours and 24 hours, and requires an explicit per-order cap.

## Test results

Measured on 2026-11-30 on a local machine:

| Suite | Command | Result |
|---|---|---|
| Contract unit, fuzz and invariant tests | `cd contracts && forge test` | 85 passed, 0 failed (12 suites) |
| Protocol package | `pnpm --filter @secondline/protocol test` | 16 passed |
| Web action rules and formatting | `cd apps/web && npx vitest run` | 5 passed |
| End-to-end on a local Anvil chain | `pnpm --filter @secondline/protocol e2e` (see REPRODUCE.md) | 4 passed |
| Public-chain smoke on QIE Mainnet | `SECONDLINE_E2E_CHAIN=1990 … pnpm smoke` (see REPRODUCE.md) | 1 passed, 8 transactions, all successful |

The end-to-end suite deploys nothing itself; it drives an already deployed escrow through delegation with both signatures, a refused delegation without consent, overdue recovery after a deterministic local time warp, and withdrawal. No test or demo uses a time override on a public chain; the mainnet smoke run uses real block time only.

## Pilot status

No pilot orders yet. Mainnet orders 1 and 2 are internal smoke-test orders and do not count as usage. Any future usage figures will list transaction links and exclude internal test wallets. There is no protocol fee in this version.

## License

MIT. See [LICENSE](LICENSE) and [THIRD_PARTY.md](THIRD_PARTY.md).

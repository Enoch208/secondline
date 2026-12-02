# SECONDLINE

[![CI](https://github.com/Enoch208/secondline/actions/workflows/ci.yml/badge.svg)](https://github.com/Enoch208/secondline/actions/workflows/ci.yml)

**Keep the order. Change the provider.**

SECONDLINE is milestone escrow on QIE where unfinished work can move to a new provider without
opening a new order, reversing accepted payments or paying any milestone twice. The customer funds
one order, providers are paid per milestone, and when a provider steps away the open part of the
job changes hands under signatures the contract checks.

- **Demo video (2:10):** https://youtu.be/m8c1zGlw1D0
- **Live app (QIE Mainnet):** https://secondline-two.vercel.app
- **Judge path:** [`/orders/2`](https://secondline-two.vercel.app/orders/2), a completed handoff on
  mainnet read straight from the contract, then [`/proof`](https://secondline-two.vercel.app/proof)
  for the deployment and its evidence
- **Escrow contract:**
  [`0x087780141702e87917bC1606dbEa341654a7D527`](https://mainnet.qie.digital/address/0x087780141702e87917bC1606dbEa341654a7D527),
  source verified on the QIE explorer
- **Reproduce everything:** [REPRODUCE.md](REPRODUCE.md) · **Threats and limits:**
  [THREAT_MODEL.md](THREAT_MODEL.md)

> **Pilot software. Not audited.** Each order is capped at 100 QIE by an immutable contract
> setting. There is no protocol fee, no owner, no admin key and no upgrade path.

---

## Contents

- [The problem](#the-problem)
- [What SECONDLINE does](#what-secondline-does)
- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Signed authorizations](#signed-authorizations)
- [Timing rules](#timing-rules)
- [Guarantees](#guarantees)
- [The verified mainnet run](#the-verified-mainnet-run)
- [Measured on QIE](#measured-on-qie)
- [Screens](#screens)
- [Data model](#data-model)
- [Tech stack](#tech-stack)
- [Running it yourself](#running-it-yourself)
- [Testing](#testing)
- [Project layout](#project-layout)
- [Known limitations](#known-limitations)
- [Licence](#licence)

---

## The problem

Invoices and ordinary escrow move money between two parties, but they do not carry the state of a
job. When a provider steps away, the customer has to reconcile what was paid, recover access,
renegotiate the rest and start a new agreement with someone else. Agencies hand work to specialists
through chats and spreadsheets that nothing enforces. The work that was already accepted gets
argued over again, and the money for the unfinished part sits with the wrong person.

## What SECONDLINE does

SECONDLINE keeps one order with one identity and lets the unfinished part of it change hands under
signed, checkable rules.

On the mainnet run below, provider A delivered the first milestone and was paid for it. The second
milestone then moved to provider B at a lower budget, 0.006 QIE down to 0.005 QIE, with both
providers' signatures. B delivered and withdrew. The order closed with every unit accounted for:
0.01 QIE funded, 0.009 QIE to the two providers, 0.001 QIE back to the customer, and the first
milestone never reopened.

The product rests on one boundary:

> **Signatures prove who agreed. The contract decides who gets paid.**

The browser prepares transactions, shows state and checks quotes before anyone signs. It never
holds funds and never decides an outcome. Every allocation is a pull credit inside
`SecondlineEscrowV2`, and money leaves the contract only through `withdraw`, called by the
recipient.

## How it works

```mermaid
flowchart LR
    A["Customer funds<br/>priced milestones"] --> B["Provider accepts<br/>before the deadline"]
    B --> C["Provider submits<br/>evidence hash"]
    C --> D{"Review window"}
    D -- "approve" --> P["Credit to provider"]
    D -- "silence" --> P
    D -- "dispute" --> R["Resolver split or<br/>mutual settlement"]
    R --> P
    B --> H["Customer exports<br/>private handoff package"]
    H --> Q["Replacement verifies it<br/>and signs a quote"]
    Q --> K{"Before due + grace?"}
    K -- "yes" --> O["Outgoing provider<br/>co-signs"]
    K -- "no" --> M
    O --> M["Customer runs migrate"]
    M --> C
    P --> W["Recipient withdraws"]
```

1. **Fund the order.** The customer funds an order as priced milestones, up to 16, in native QIE,
   and names a provider and a resolver. A hash of the private terms package goes on chain; the
   package itself is downloaded and shared directly.
2. **Accept before work starts.** Only the named provider can accept, and only before the
   acceptance deadline. Until then the customer can cancel and recover everything.
3. **Submit, review, settle.** The assignee submits a milestone with a hash of privately delivered
   evidence. The customer approves or disputes inside the review window. If the customer stays
   silent, the provider can claim once the window closes. A dispute is settled by the resolver, who
   can only split that milestone's amount, or by a settlement the provider signs and the customer
   executes.
4. **Hand off what is unfinished.** The customer exports a private handoff package. The replacement
   verifies it locally and signs an EIP-712 quote that binds the order revision, asset, terms hash,
   package digest, the exact milestone snapshot and an expiry.
5. **Consent, or recovery.** Before the overdue cutoff (due date plus grace) the outgoing provider
   must co-sign the same quote. After the cutoff the customer can recover the work without that
   signature.
6. **Migrate in one transaction.** The selected open milestones get the new assignee, budget and
   deadline, any savings become a withdrawable credit for the customer, and the revision increases.
   Accepted, submitted and disputed milestones never move.
7. **Withdraw.** Every party pulls their own credit. Nothing is pushed.

## Architecture

There is no backend server and no database. The app reads authoritative state from the contract,
rebuilds history from contract events in bounded block ranges, and every write is signed in the
participant's own wallet.

```mermaid
flowchart TB
    subgraph People
        Cu["Customer"]
        Pr["Provider and<br/>replacement"]
        Re["Resolver"]
    end

    subgraph Browser["Browser: Next.js app on Vercel"]
        UI["Order, handoff and<br/>dispute screens"]
        Pkg["Terms, evidence and handoff<br/>packages: RFC 8785 hashes"]
        Gas["Checked gas<br/>before every write"]
    end

    subgraph Wallets
        QW["QIE Wallet or any<br/>EIP-6963 wallet"]
    end

    subgraph QIE["QIE Mainnet, chain 1990"]
        RPC["RPC failover<br/>rpc1 to rpc5"]
        SC["SecondlineEscrowV2<br/>no owner · immutable"]
        Ev["Events"]
    end

    Cu --> UI
    Pr --> UI
    Re --> UI
    Cu -. private files sent directly .- Pr
    UI --> Pkg
    UI --> Gas
    Gas --> QW
    QW --> RPC
    UI --> RPC
    RPC --> SC
    SC --> Ev
    Ev --> UI
```

### The contract

| File                                     | What it owns                                                                     |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| `contracts/src/ISecondlineEscrowV2.sol`  | The interface: structs, functions and events                                     |
| `contracts/src/SecondlineEscrowV2.sol`   | Create, accept, cancel, submit, approve, dispute, claim                          |
| `contracts/src/SecondlineMigration.sol`  | `migrate`, all or nothing                                                        |
| `contracts/src/SecondlineSettlement.sol` | `refundOpen`, `resolveDispute`, `resolveMutually` and the shared settlement path |
| `contracts/src/SecondlineSignatures.sol` | The EIP-712 domain, the three typehashes, ECDSA and ERC-1271 checks              |
| `contracts/src/SecondlineLedger.sol`     | Storage, immutable terms, credits, `withdraw` and views                          |
| `contracts/src/ISecondlineErrors.sol`    | Every custom error, decoded by the app from the ABI                              |
| `contracts/script/Deploy.s.sol`          | Deployment from environment variables; refuses short periods on mainnet          |

Solidity 0.8.28 for the `paris` EVM, optimizer at 200 runs, 15,567 bytes of runtime code. From
OpenZeppelin 5.6.1 it uses `ECDSA`, `SafeERC20`, `ReentrancyGuard` and `IERC1271`. Every state
change is `nonReentrant`.

### The protocol package

`packages/protocol` is the TypeScript shared by the app and the end-to-end tests.

| Module                         | What it does                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------- |
| `chains.ts`                    | QIE Mainnet, QIE Testnet and a local chain, with RPC failover and explorer links      |
| `abi.ts`                       | The escrow ABI, generated from the Foundry build by `pnpm abi`                        |
| `typed-data.ts`                | The EIP-712 domain and types, and `itemsHash` for migration items                     |
| `canonical.ts`                 | RFC 8785 canonical JSON and the commitments hashed on chain                           |
| `terms-package.ts`, `terms.ts` | The private terms package, scope hashes, pilot periods and status names               |
| `manifest.ts`, `evidence.ts`   | Handoff package manifests and evidence packages, with their hashes                    |
| `quote.ts`, `settlement.ts`    | Signed handoff quotes and mutual settlements: schemas, typed data and signer recovery |
| `amount.ts`                    | Base-unit amounts as `bigint`, parsed and formatted without floats                    |

## Signed authorizations

All three use the EIP-712 domain `SECONDLINE` / `2` / chain id / escrow address, and every one
binds the order's current revision and an inclusive expiry. Smart-contract wallets can sign through
ERC-1271.

| Type               | Signed by                                                        | Needed for                                    | Binds                                                                                        |
| ------------------ | ---------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `Migration`        | The replacement, always; the outgoing provider before the cutoff | Moving open milestones to a new provider      | Order, revision, outgoing, replacement, asset, `itemsHash`, terms hash, handoff hash, expiry |
| `RefundConsent`    | The assignee                                                     | Refunding an open milestone before its cutoff | Order, milestone, revision, asset, amount, expiry                                            |
| `MutualSettlement` | The assignee                                                     | Settling a dispute without the resolver       | Order, milestone, revision, asset, provider amount, resolution hash, expiry                  |

`itemsHash` is opaque in a wallet prompt. The replacement enters each new budget and deadline
before signing, and the consent and execute screens decode the quote and show every milestone's
old and new budget and deadline before the outgoing provider signs or the customer executes.

## Timing rules

Every boundary is exact and enforced by the contract. On mainnet the review period is 48 hours and
the grace period 24 hours, both immutable.

| Action                                           | Who                  | Allowed when                                               |
| ------------------------------------------------ | -------------------- | ---------------------------------------------------------- |
| `createOrder`                                    | Customer             | Acceptance deadline in the future, every due date after it |
| `acceptOrder`                                    | The named provider   | Before the acceptance deadline                             |
| `cancelUnaccepted`                               | Customer             | While the order is still waiting for acceptance            |
| `submitMilestone`                                | Assignee             | Before due date + grace                                    |
| `approveMilestone`                               | Customer             | While the milestone is submitted                           |
| `disputeMilestone`                               | Customer             | Before submission + review period                          |
| `claimUncontested`                               | Assignee             | From submission + review period                            |
| `refundOpen`, `migrate` without outgoing consent | Customer             | From due date + grace                                      |
| `withdraw`                                       | Anyone with a credit | Any time                                                   |

## Guarantees

Each of these is enforced in the contract and covered by named tests in `contracts/test/`.

| Guarantee                                                          | How                                                                                       | Where                                                                                                                           |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| An order holds exactly what was sent                               | Exact native value; balance-delta check on token funding                                  | `test_createRequiresExactNativeValue`, `test_feeOnTransferFundingRejectedByBalanceDelta`, `testFuzz_createFundsExactTotal`      |
| Unfinished work moves; the order and earlier settlements stay      | `migrate` touches only the listed open milestones                                         | `test_earlyMigrationWithBothSignatures`, `test_demoScenarioOverdueRecovery`                                                     |
| Delivered or disputed work never moves                             | Every item must be `Open` and held by the outgoing provider                               | `test_nonOpenMilestonesCannotMigrate`, `test_refundRejectsNonCustomerAndSubmittedWork`                                          |
| The outgoing provider consents before the cutoff, not after        | The outgoing signature is required while any item is before due + grace                   | `test_beforeCutoffWithoutOutgoingConsentReverts`, `test_mixedCutoffBatchRequiresOutgoingSignature`                              |
| A handoff can only lower a budget                                  | `0 < new amount ≤ old amount`; savings credited to the customer                           | `test_budgetIncreaseAndZeroAmountRejected`, `testFuzz_migrationSavingsConserve`                                                 |
| Stale, replayed, cross-chain or tampered quotes revert             | Revision, expiry, domain, item hash and snapshot are all checked                          | `EscrowMigrationAuth.t.sol`, 12 tests                                                                                           |
| One bad item rolls back the whole handoff                          | Items are validated before anything is written                                            | `test_invalidItemRollsBackWholeBatch`                                                                                           |
| The old provider loses authority after a handoff                   | Submit and claim check the current assignee                                               | `test_oldProviderLosesAuthorityAfterMigration`                                                                                  |
| A milestone settles once                                           | Terminal statuses reject every further settlement                                         | `test_terminalMilestoneCannotSettleAgain`, `test_approvedRecordsAreNotOverwritten`                                              |
| The resolver can only split a disputed milestone and is never paid | Resolver checked per order; amount bounded by the milestone                               | `test_resolverCannotTouchUndisputedOrUnrelatedOrders`, `test_resolverBoundsAndAuthority`, `invariant_resolverNeverCredited`     |
| Every unit is conserved and the contract stays solvent             | `funded = remaining + provider allocations + customer credits`, checked over random calls | `invariant_orderFundsConserved`, `invariant_assetSolvency`                                                                      |
| A credit is paid once, even under reentrancy                       | Credit zeroed before the transfer; `nonReentrant`                                         | `test_reentrantWithdrawPaysOnce`, `testFuzz_withdrawPaysExactlyOnce`                                                            |
| A failed payout keeps the credit                                   | The whole withdrawal reverts                                                              | `test_failedNativeTransferRevertsAndKeepsCredit`, `test_failedTokenTransferKeepsCredit`                                         |
| Stray funds never become anyone's credit                           | No `receive`; credits come only from order accounting                                     | `test_plainNativeTransferIsRejected`, `test_forcedNativeBalanceCreatesNoCredit`, `test_unsolicitedTokenTransferCreatesNoCredit` |
| Browser signatures verify in Solidity                              | Digest checked against an independent EIP-712 encoder and signed with viem end to end     | `test_digestMatchesIndependentEip712Encoder`, `packages/protocol/e2e/scenario.e2e.ts`                                           |
| Smart-contract wallets can sign                                    | ERC-1271 for signers with code                                                            | `test_smartWalletReplacementSignsViaErc1271`                                                                                    |
| Mainnet cannot run with short review or grace periods              | The deploy script refuses anything but 48 h and 24 h on chain 1990                        | `test_mainnetRejectsShortPeriods`                                                                                               |
| A wallet is never handed a gas limit that cannot run               | The app estimates gas itself, asks again if the answer is implausibly low, and adds 20%   | `apps/web/lib/checked-gas.ts`, `apps/web/lib/checked-gas.test.ts`                                                               |

## The verified mainnet run

Order 2 on the live escrow, run with `pnpm smoke` between internal test wallets on real block time
and recorded in [`deployments/1990-smoke.json`](deployments/1990-smoke.json). Open it at
[`/orders/2`](https://secondline-two.vercel.app/orders/2): the page reads the order from the
contract and rebuilds the history from its events.

| Step                                                         | Transaction                                                                                                        | Block    |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | -------- |
| Customer creates and funds two milestones, 0.01 QIE          | [`0xcfce03dd…`](https://mainnet.qie.digital/tx/0xcfce03dd92a9a0c08f224142ef94e345582c7d63e59c92282911f66cea69db07) | 12287589 |
| Provider A accepts                                           | [`0x65a7ff1b…`](https://mainnet.qie.digital/tx/0x65a7ff1b88585ae8565b57ba2e6826d9be843f0052bb603b78c1d011adaa3924) | 12287590 |
| A submits milestone 1                                        | [`0x59fb07d6…`](https://mainnet.qie.digital/tx/0x59fb07d606ffe33863f811b56f93ccd9349a5c73b74c7ec9f117ff00ce3f1854) | 12287592 |
| Customer approves milestone 1                                | [`0xa3381ebe…`](https://mainnet.qie.digital/tx/0xa3381ebe6e97ee62e95e70c1c2accfb13ae65fec68846df66ff6b0592d63c2ab) | 12287593 |
| Customer executes the handoff to provider B, both signatures | [`0x138145c9…`](https://mainnet.qie.digital/tx/0x138145c98bf9b1b9e93506f646bc0bc21f13b52e1ce788cfc8a815e4e7953e14) | 12287595 |
| B submits milestone 2                                        | [`0x5c384f15…`](https://mainnet.qie.digital/tx/0x5c384f15fc70d5397893b28fb654d732c0b25ed9e8b7f5299cfc793c308b3827) | 12287597 |
| Customer approves milestone 2                                | [`0x43e468a0…`](https://mainnet.qie.digital/tx/0x43e468a08502d73777a74326a447455cc23436fc537f1bc2564ce3f7d82bc12f) | 12287599 |
| B withdraws 0.005 QIE                                        | [`0x60724a9d…`](https://mainnet.qie.digital/tx/0x60724a9db2518c02e94cffe1df91df591a199118a88b18bfa0991d4751fe2f38) | 12287600 |

Read back from the contract afterwards: order 2 is `Closed` at revision 6; 0.01 QIE funded, 0.009
QIE allocated to providers, 0.001 QIE credited to the customer, nothing left in escrow; milestone 1
settled to A at 0.004 QIE; milestone 2 reassigned from A to B, re-budgeted from 0.006 to 0.005 QIE
and settled.

These are demonstration transactions between internal wallets, not usage. There are no pilot
orders yet. Order 1 is an earlier attempt that stopped when its accept transaction ran out of gas
(see the next section); its 0.01 QIE stays escrowed until the test customer cancels it.

### The deployment

|                    |                                                                                                                                                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escrow             | [`0x087780141702e87917bC1606dbEa341654a7D527`](https://mainnet.qie.digital/address/0x087780141702e87917bC1606dbEa341654a7D527)                                                                                   |
| Deploy transaction | [`0x390d62d2…d836b9cb`](https://mainnet.qie.digital/tx/0x390d62d2c1f9e846764f6325f586ec1dafbb126280bd023dce94ebbed836b9cb), block 12287292, 3,446,426 gas                                                        |
| Source             | Verified on the QIE Blockscout explorer. It reports a partial match because the build omits the metadata hash (`bytecode_hash = "none"`, `cbor_metadata = false`); the bytecode and constructor arguments match. |
| Per-order cap      | 100 QIE, native QIE only                                                                                                                                                                                         |
| Review / grace     | 48 hours / 24 hours                                                                                                                                                                                              |
| Record             | [`deployments/1990.json`](deployments/1990.json), written from on-chain reads                                                                                                                                    |

Read back after the deploy: `reviewPeriod` 172800, `gracePeriod` 86400, `capOf(0x0)` 100 QIE,
`maxMilestones` 16, and `domainSeparator` equal to an independently computed EIP-712 domain for
`SECONDLINE` / `2` / 1990 / this address. QIE Testnet is not deployed.

## Measured on QIE

- **Chains.** QIE Mainnet 1990 and Testnet 1983, both confirmed with `eth_chainId`. Mainnet RPCs
  `rpc1` to `rpc5` answer with the expected chain id and serve as read failover. Both explorers run
  Blockscout, and `scripts/verify-source.sh` submits source there.
- **A stale gas estimate.** One `eth_estimateGas` answer came from a state older than the
  deployment and returned 21,204, intrinsic gas only, so that transaction ran out of gas. The same
  estimate against the latest block returns 63,118. The app now checks every estimate before the
  wallet sees it, and the smoke script uses fixed limits.
- **Gas billing.** Every smoke transaction was charged exactly half of its gas limit, so limits
  should sit close to the real need. The app adds 20% to its own estimate rather than a fixed
  ceiling.
- **Wallets.** QIE Wallet through EIP-6963 discovery (`rdns` `me.qiewallet`), a `window.qie`
  fallback, and any other injected EIP-1193 wallet. The app switches or refuses the wrong chain
  before any write.
- **QIE ID names.** The app shows a participant's `.qie` name next to its address. The new-order
  form looks up a `.qie` name and fills in the address only after you choose it. Names resolve on
  chain through QIE's wallet and paid record stores. The store implementations are pinned, so an
  upgrade stops resolution instead of redirecting it. A reverse name appears only when it resolves
  forward to the same address, and only plain ASCII names are accepted. A name is labelled as a
  readable name, never as verified identity.
- **Assets.** Native QIE only. QUSDC is not enabled.

## Screens

| Route                                | What it is for                                                                                |
| ------------------------------------ | --------------------------------------------------------------------------------------------- |
| `/`                                  | What SECONDLINE does and does not do                                                          |
| `/orders`                            | Orders where the connected wallet is customer, original provider or replacement; lookup by ID |
| `/orders/new`                        | Participants, milestones and scope, review, download the private terms package, fund          |
| `/orders/[id]`                       | Balances, milestones with role-specific actions, withdraw, event history with explorer links  |
| `/orders/[id]/handoff`               | Package (customer), quote (replacement), consent (outgoing provider), execute (customer)      |
| `/orders/[id]/dispute/[milestoneId]` | Resolver split, or provider-signed mutual settlement executed by the customer                 |
| `/proof`                             | Deployment, source verification, the mainnet run, tested properties and limits                |

Actions shown depend on the connected address and the current chain state; the contract enforces
the same rules independently. With no deployment configured, every write is disabled and the page
says why. Nothing is shown as paid, settled or migrated before a successful receipt and a refetch.

## Data model

Everything lives in the contract. Orders are numbered from 1 and milestones from 0 within an order.

```mermaid
erDiagram
    ORDER ||--|{ MILESTONE : "has 1 to 16"
    ORDER ||--o{ CREDIT : "allocates"
    ORDER {
        address customer
        address originalProvider
        address resolver
        address asset
        uint256 funded
        uint256 remaining
        uint256 providerAllocated
        uint256 customerRefundAllocated
        uint64 acceptBy
        uint64 revision
        bytes32 termsHash
        enum status
    }
    MILESTONE {
        address assignee
        uint256 amount
        uint64 dueAt
        uint64 submittedAt
        bytes32 scopeHash
        bytes32 evidenceHash
        enum status
    }
    CREDIT {
        address asset
        address account
        uint256 claimable
    }
```

```mermaid
stateDiagram-v2
    [*] --> Open
    Open --> Open: migrate (new assignee, lower budget)
    Open --> Submitted: submitMilestone
    Open --> Refunded: refundOpen or cancel
    Submitted --> Settled: approve or claim
    Submitted --> Disputed: disputeMilestone
    Disputed --> Settled: provider gets all
    Disputed --> Refunded: customer gets all
    Disputed --> SplitSettled: split
    Settled --> [*]
    Refunded --> [*]
    SplitSettled --> [*]
```

An order moves from `PendingAcceptance` to `Active` on acceptance, to `Cancelled` if the customer
cancels first, and to `Closed` in the same transaction as its last milestone's terminal state. Each
mutation increases the order's revision by one; `withdraw` does not.

## Tech stack

| Layer    | Choice                                                                                      |
| -------- | ------------------------------------------------------------------------------------------- |
| Contract | Solidity 0.8.28, Foundry 1.5.1, OpenZeppelin 5.6.1                                          |
| Chain    | QIE Mainnet (1990), QIE Blockscout explorer                                                 |
| Frontend | Next.js 16.4, React 19.3, Tailwind CSS 4.3, Hugeicons                                       |
| Web3     | wagmi 3.7, viem 2.58, EIP-6963 wallet discovery                                             |
| Data     | zod 4.6 at every boundary, RFC 8785 canonical JSON, `bigint` base units throughout          |
| Tests    | Forge unit, fuzz and invariant tests, Vitest, viem end to end against Anvil and QIE Mainnet |
| Tooling  | pnpm 10.33 with exact pins, Node 24, GitHub Actions, Vercel                                 |

## Running it yourself

You need Node 24, pnpm 10 and Foundry 1.5.1.

```bash
pnpm install
cd contracts && forge test && cd ..
pnpm test
pnpm dev                              # http://localhost:5220
```

The app reads its deployment from three variables in `apps/web/.env.local`:

| Variable                       | Mainnet value                                |
| ------------------------------ | -------------------------------------------- |
| `NEXT_PUBLIC_CHAIN_ID`         | `1990`                                       |
| `NEXT_PUBLIC_ESCROW_ADDRESS`   | `0x087780141702e87917bC1606dbEa341654a7D527` |
| `NEXT_PUBLIC_DEPLOYMENT_BLOCK` | `12287292`                                   |

| Command               | What it does                                                        |
| --------------------- | ------------------------------------------------------------------- |
| `pnpm dev`            | The app with hot reload                                             |
| `pnpm gate`           | Typecheck, unit tests and the production build                      |
| `pnpm test:contracts` | Every forge test, including fuzz and invariants                     |
| `pnpm abi`            | Rebuild the contract and regenerate the ABI the app uses            |
| `pnpm e2e:local`      | The handoff scenario against a deployed escrow on a local chain     |
| `pnpm smoke`          | The public-chain handoff smoke run, with throwaway wallets          |
| `pnpm deploy:mainnet` | Deploy from a Foundry keystore, then record `deployments/1990.json` |
| `pnpm verify:source`  | Submit the source to the QIE explorer                               |

[REPRODUCE.md](REPRODUCE.md) walks through a local chain, the end-to-end suite, a keystore deploy
and the smoke run step by step. Deployments use a Foundry keystore, so a private key is never typed
into a command.

## Testing

**85 contract tests, 48 TypeScript unit tests and 4 end-to-end scenarios**, run on every push in
GitHub Actions, plus the 8-transaction mainnet run above. Fuzz tests run 1,000 times each; each
invariant runs 1,000 sequences of 64 random calls, and the handler is not allowed to revert.

| Suite                                   | Tests | What it covers                                                                                                           |
| --------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------ |
| `EscrowCreate.t.sol`                    | 10    | Funding, limits, participants, dates, acceptance                                                                         |
| `EscrowLifecycle.t.sol`                 | 10    | Happy path, cancellation, closed and terminal states, withdrawal                                                         |
| `EscrowReview.t.sol`                    | 7     | Submission, review and dispute windows, revision counting                                                                |
| `EscrowDispute.t.sol`                   | 6     | Resolver splits and bounds, mutual settlement and its signature checks                                                   |
| `EscrowRefund.t.sol`                    | 7     | Consented and overdue refunds, late submission, revision binding                                                         |
| `EscrowMigration.t.sol`                 | 8     | Handoffs with and without consent, rollback, chained handoffs                                                            |
| `EscrowMigrationAuth.t.sol`             | 12    | Stale, expired, replayed, tampered, wrong-domain and wrong-signer quotes                                                 |
| `EscrowSafety.t.sol`                    | 7     | Reentrancy, failed and forced transfers, EIP-712 digest, ERC-1271                                                        |
| `EscrowToken.t.sol`                     | 8     | The token path: caps, allowances, fee-on-transfer, unsolicited transfers                                                 |
| `EscrowFuzz.t.sol`                      | 4     | Exact funding, savings conservation, split conservation, single payout                                                   |
| `invariant/EscrowInvariant.t.sol`       | 3     | Conservation per order, solvency per asset, resolver never credited                                                      |
| `Deploy.t.sol`                          | 3     | Deploy script terms and the mainnet period guard                                                                         |
| `packages/protocol/test/`               | 28    | Canonical JSON, manifests, quotes, settlements, typed data, QIE ID name resolution                                       |
| `apps/web/lib/*.test.ts`                | 20    | Which actions each role sees, duration text, checked gas, quote consent checks, transaction outcomes, QIE ID read errors |
| `packages/protocol/e2e/scenario.e2e.ts` | 4     | Delegation with both signatures, refused consentless delegation, overdue recovery, withdraw-only payout                  |

The token path is tested but not enabled on mainnet, where the token cap is zero.

## Project layout

| Path                 | What lives there                                                                        |
| -------------------- | --------------------------------------------------------------------------------------- |
| `contracts/src/`     | The escrow, split into ledger, signatures, migration and settlement                     |
| `contracts/test/`    | The suites above, fixtures, mocks and the invariant handler                             |
| `contracts/script/`  | The deploy script                                                                       |
| `packages/protocol/` | Chains, ABI, EIP-712 types, canonical JSON, package and quote schemas, end-to-end tests |
| `apps/web/`          | The Next.js app: routes, order, handoff and dispute components, wallet and gas helpers  |
| `scripts/`           | Deploy, record, verify and ABI generation                                               |
| `deployments/`       | One JSON record per chain, written from on-chain reads, and the smoke run record        |

## Known limitations

- **Not audited.** Pilot software with a 100 QIE cap per order. The tests and invariants are
  evidence, not an audit.
- **A hash proves bytes, not quality.** A matching hash proves the exact bytes of a package, not
  the quality, completeness, authorship or legal transfer of the work.
- **Private files stay off chain.** The app cannot grant, enforce or revoke access to them.
- **An unreachable resolver can lock a disputed milestone** until both parties settle mutually.
- **Quotes go stale.** A signed quote is usable until it expires or the order revision changes.
  Any other action on the same order, even on a different milestone, changes the revision, so a
  pending quote then has to be signed again. No funds are at risk.
- **Scope is fixed per order.** A replacement cannot raise a budget; more work needs a new order.
- **Indexers must read statuses.** A dispute resolved fully for the customer emits
  `MilestoneSettled` with status `Refunded`, and a cancellation emits only `OrderCancelled`;
  `MilestoneRefunded` is emitted only by `refundOpen`.
- **MetaMask may flag the new address.** MetaMask's live site check can show a phishing warning on
  the new `vercel.app` address before any request is signed. A review has been requested.
- **Native QIE only** on mainnet, and no testnet deployment.

## Licence

MIT. See [LICENSE](LICENSE). Third-party notices are in [THIRD_PARTY.md](THIRD_PARTY.md).

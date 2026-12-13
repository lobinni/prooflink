# ProofLink

A token launch can name any website in its metadata, and wallets show that link as a fact. ProofLink checks it from
both sides — the launch log and the page — lets the team bond GEN behind the claim, and lets anyone challenge it.
Validators must agree before a link, a bond or a payout changes.

**Current deployment:** GenLayer Studio, contract
[`0x1B5183adf364C018dd8ef0321C3Baa8867d8d20E`](https://explorer-studio.genlayer.com/address/0x1B5183adf364C018dd8ef0321C3Baa8867d8d20E)
— the address always lives in `deployments/deployments.json`.

## How it works

1. **The launch says who it is.** The contract reads the launch log from the chain RPC at the block the caller
   gives, and takes the wallet, the configuration and the claimed channels from that log — never from the caller.
2. **The site says which token is theirs.** Each validator renders one page of the claimed website (same host or a
   subdomain only). Code looks for the token address; if it is there, the model sees at most three passages of ±400
   characters around it and answers one word. Code also records whether the page links the claimed X and Telegram
   accounts.
3. **The team backs it.** Only the wallet that launched the token can bond, and it bonds from deposited credit.
4. **Anyone can break it.** A challenger stakes a fifth of the bond (at least 0.01 GEN). If the page still names the
   token, the stake goes to the team. If it does not, a second reading at least two hours later decides: the
   challenger takes the stake and the bond, or gets the stake back.

A link says the launch wallet and the website belong together. It is not a safety rating.

## Repository layout

| Path | What it is |
| --- | --- |
| `contracts/proof_link.py` | The GenLayer contract: readings, consensus agreement, bond, challenge, settlement, credit. |
| `scripts/` | Deploy, verify, discover launches, and run live calls against the deployed contract. |
| `deployments/` | The network registry and the deployed contract addresses — one address, one file. |
| `samples/` | Ready-to-fill request shapes for a live campaign. |
| `templates/` | Templates for a network, a deployment record, the live test plan and the manual test checklist. |
| `docs/` | Architecture, configuration, deployment, testing (automated, manual, live) and the HTTP surface. |
| `tests/` | Contract rule tests (Python) and contract arithmetic plus configuration tests (JavaScript). |
| `src/` | The web application: the ledger interface, three API routes and the single address resolver. |

## Run it

```bash
npm ci
npm run dev
```

No environment variable is needed to start. The application resolves the contract address in this order: an address
typed into the connection panel, then `NEXT_PUBLIC_CONTRACT_ADDRESS`, then the active entry of
`deployments/deployments.json`.

## Test it live, from the browser

1. Open the application and press **Connect MetaMask** (or **Connect OKX Wallet**, when both are installed) in the
   margin rail. The wallet is asked for an account, moved to the network of this deployment, and topped up so every
   transaction carries the GEN its fees need. No plugin and no server key: the wallet is the only signer.
2. Press **Load sample** in *02 Open a reading* and pick a board. It fills the fields that are still empty with
   values from this deployment or from the chain — it never overwrites what you typed and never invents a result.
3. Run the reading. The wallet signs, the fee distribution is attached, and the answer appears as a sentence: the
   verdict, or the reason the contract refused.

Every transaction is signed by the connected wallet. With no wallet connected the interface sends nothing and says
so; reading the ledger needs no wallet at all.

```bash
python3 -m unittest discover -s tests/python   # 25 tests, the contract's rule functions
node --test tests/*.test.mjs                   # 12 tests, contract arithmetic and configuration
npm run typecheck && npm run build             # type check and production build
```

- Manual click-through: [docs/MANUAL_TESTING.md](docs/MANUAL_TESTING.md)
- Live contract campaign: [docs/LIVE_TESTING.md](docs/LIVE_TESTING.md)
- Architecture and rules: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Configuration: [docs/CONFIG.md](docs/CONFIG.md)
- Deployment and address replacement: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)

## What you should see after following these instructions

**After `npm ci && npm run dev`:**

- The masthead states the question in one line, with three numbered steps beneath it.
- The left margin rail shows **Connection**, the network name, chain id 61999, the source of the address
  (`the deployment record`) and a link to the explorer.
- Section **01 The ledger** loads the live contract: with no readings yet it says *"Nothing has been read yet"* and
  invites you to open one — it never invents rows.
- Section **04 Account** shows the running totals (held, credit, withdrawn, readings) read from the chain.

**After pressing Connect MetaMask or Connect OKX Wallet:**

- The rail shows the account, its balance in GEN, and which key signs the next call.
- **Top up fees** tops the address up when it falls below what a transaction costs, and says so in words — a call
  never reaches the network without the GEN to pay for it.

**After pressing Load sample:**

- A list of boards appears with what each one fills and what the contract is expected to answer.
- The empty fields of the form are filled; fields you already typed are left alone.

**After a reading (`docs/MANUAL_TESTING.md`, step 3):**

- A new row appears in the ledger with a stamped verdict — *Linked*, *Not linked*, *Unclear* or *Challenged* — the
  reason in plain words, the bond and the stake in figures, and the reading time.
- Section **03 Rulings** lists that reading in the docket with its outcome, reason and what it changed.
- Refreshing keeps the row; the ledger reads the contract, not a cache in the page.

**After a refused call (expected, not an error):**

- The form or the operation card shows a red sentence explaining why — for example that the page is not on the
  website the launch names, that only the launch wallet can bond, or that the second reading opens two hours after
  the challenge.

**When nothing is configured:**

- Section 01 explains in two sentences how to deploy or to paste an address, and the connection panel says
  *no source: nothing is configured yet* — no fake data is shown in any state.

## Limits

- Test networks only; nothing recorded here has value.
- The site has to publish the address. ProofLink proves a link, it does not find one.
- X and Telegram are checked *through the website*: a tick means the site links that account.
- One page per check, and the page must be on the website the launch names.
- A team that loses control of its website can lose its bond. That is the point of the bond.

MIT License.

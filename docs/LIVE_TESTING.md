# Live testing

This guide runs the deployed contract against **real launches and real websites**. Nothing in it uses sample rows,
stubbed readings or a fixture page: every value comes from the chain or from a site that is actually online.

Prerequisites: Node 20+, network access to the RPC in `deployments/networks.json`, and a launcher whose launches you
can read (factory address and event topic — see step 1). The contract this guide runs against is the one recorded in
`deployments/deployments.json`; every command reads it from there unless you pass `--contract`.

For the same campaign without a terminal, use [MANUAL_TESTING.md](MANUAL_TESTING.md) — the interface performs
exactly these calls, and the checklist in `../templates/manual-test-checklist.md` records what you saw.

## 1. Point the project at a real launcher

Open `deployments/networks.json` and fill in the `launcher` block of the network you are using:

- `rpc` — the chain the launches live on (this is a different chain from the one ProofLink deploys to).
- `factory` — the address that emits the launch event.
- `topic` — the first topic of that event, i.e. the keccak hash of its signature.
- `event` — the signature itself, for the record; the contract decodes token, launch wallet, configuration id and
  metadata URI from it.

Find those two values by asking the RPC for the logs of the emitting contract over a block range you know it was
active in. `scripts/find-launch.mjs` does exactly that and prints the tokens it finds:

```bash
node scripts/find-launch.mjs --network studio --from 0 --to latest
```

If it prints `no launches in that range`, the factory or the topic is wrong, or the range does not cover a launch.

## 2. Deploy

```bash
node scripts/deploy.mjs --network studio
```

The script rewrites the marked configuration block of `contracts/proof_link.py` with the launcher from step 1,
deploys, prints the contract address and the explorer link, and records everything in
`deployments/deployments.json`. Confirm the code that is on chain matches the source:

```bash
node scripts/verify-code.mjs --network studio
```

## 3. Prepare a signer

```bash
export GENLAYER_PRIVATE_KEY=0x...    # optional: reuse one signer across runs
```

Without it a fresh signer is created and funded from the network faucet. Every command below prints the signer,
its balance and its credit at the start.

These commands are the **command-line** campaign: they sign with a key you hold on your machine. The interface takes
the other route — connect **MetaMask** or **OKX Wallet** in the margin rail and every transaction is signed there,
with the fee distribution attached and the wallet topped up first. Both paths call the same contract; neither holds
a key for the other.

## 4. Open a reading on a real launch

Take a token and a block straight from the output of step 1, and a page that is on the website the launch names:

```bash
node scripts/live-run.mjs check --token 0x... --block 123456 --page https://the-project.example/token
```

Expected outcomes, in the order they can appear:

| Reading | Contract answers |
| --- | --- |
| The launch exists, the page is on the named site and presents the address as its own | `LINKED` |
| The address is not on the page | `NOT_LINKED` — "the token address is not on the page" |
| The page is on another host than the launch names | refused before any reading — "the page is not on the website the launch names" |
| No launch at that block | refused — "no launch" |
| The site renders no text at all | `UNCLEAR` |

Run `node scripts/live-run.mjs list` after each call; the ledger grows with every accepted reading.

## 5. Bond

Only the launch wallet can bond, and only a `LINKED` link:

```bash
node scripts/live-run.mjs deposit --amount 1
node scripts/live-run.mjs bond --token 0x... --amount 0.2
```

Refusals you should see while proving the rules: bonding from any other signer ("only the wallet that launched this
token can bond it"), bonding below 0.1 GEN, bonding a link that is not `LINKED`, and bonding while the bond is
already being released.

## 6. Challenge

From a second signer (the team cannot challenge its own link):

```bash
GENLAYER_PRIVATE_KEY=0x... node scripts/live-run.mjs challenge --token 0x...
```

- If the page still names the token, the challenge is dismissed immediately and the stake moves to the team's
  credit.
- If the page does not, the link becomes `CHALLENGED`, the stake is held, and `challenge_until` is two hours later.

Verify the holding: `node scripts/live-run.mjs list` shows the stake, and `totals` shows `held` grown by the stake
while `owed` shrank by the same amount.

## 7. Settle

After `challenge_until`:

```bash
node scripts/live-run.mjs settle --token 0x...
```

| Second reading | Result |
| --- | --- |
| The address is still missing | Upheld: the challenger receives the stake **and** the bond; the link is `NOT_LINKED`. |
| The address is back on the page | Dismissed: the link stands, the challenger receives the stake back. |
| Unclear | Nothing moves; the challenge extends by two hours, up to five tries. After the fifth, the stake returns and the link stays `UNCLEAR` with its bond held. |

To see the upheld path live, take the page offline or replace it with a short page that does not carry the address
between the challenge and the settlement, then settle. To see the dismissed path, restore the page first.

## 8. Exit and reconcile

```bash
node scripts/live-run.mjs unbond --token 0x...      # starts a two-day wait
node scripts/live-run.mjs release --token 0x...     # refused until the wait passes and the link is LINKED
node scripts/live-run.mjs withdraw                  # GEN only ever leaves here, to the caller
node scripts/live-run.mjs totals                    # held + owed must equal the contract balance
```

## 9. Read it in the interface

Open the application, enter the contract address in the connection panel (it is read from
`deployments/deployments.json` automatically) and reload. The ledger, the rulings docket and the account panel show
the same readings you just wrote. The connection panel accepts any address, so you can point the interface at an
older deployment without touching the code.

## Recording a run

Copy `templates/live-test-plan.md`, fill in the transaction hashes and outcomes you observed, and keep it next to
the deployment record. A run is only reproducible when the launcher, the launch block and the page URL are written
down alongside the result.

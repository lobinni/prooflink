# Manual testing

A click-through of the interface against the deployed contract. Every step says what to do and what you should see.
Nothing here uses sample rows: the ledger only ever shows readings the contract has recorded.

**Preconditions:** Node 20+, `npm ci`, and the contract address in `deployments/deployments.json`.

```bash
npm ci
npm run dev
```

No environment variable is needed to start. Open `http://localhost:3000`.

## 1. First paint

| Step | What you should see |
| --- | --- |
| Open the application | A masthead on engraved paper: one line stating the question, then three numbered steps. |
| Look at the left margin rail | The mark, the wordmark, five numbered sections, and a **Connection** block. |
| Read the Connection block | *Reading the address from the deployment record*, the network label, chain id `61999`, the launcher status, and a link to the explorer. |
| Scroll to **01 The ledger** | Either the live totals (held, credit, withdrawn, readings) or the sentence *Nothing has been read yet*. Never fabricated rows. |
| Scroll to **04 Account** | The four running totals, read from the contract. |

If the rail says *no source: nothing is configured yet*, the address record is missing — check
`deployments/deployments.json`.

## 2. The three routes

Open each in the browser:

| Route | What you should see |
| --- | --- |
| `/api/config` | JSON with `configured: true`, `source: "deployment"`, the checksummed address, the network and `signer`. |
| `/api/registry?view=links` | JSON with `total`, `links`, `totals`, `cached` and `fetchedAt`. |
| `/api/health` | JSON with `ok: true` and `database: true` or `false` (false means no `DATABASE_URL`, which is fine). |

Reload `/api/registry?view=links` twice within a few seconds: the second answer carries `cached: true`.

## 3. Open a reading

In **02 Open a reading**, press **Load sample** to fill the empty fields from a board (section 8), or type a real
token address, the block it was launched in, and a page on the website that launch names, then run the reading.
The reading is signed by the wallet when one is connected, otherwise by the key on the server.

| Outcome | What you should see |
| --- | --- |
| The contract accepts it | A green sentence with the status and the reason, a link to follow the transaction, and a new row in the ledger with a stamped verdict. |
| The contract refuses it | A red sentence quoting the refusal — *no launch*, *the page is not on the website the launch names*, and so on. This is a normal answer, not an error. |
| The launcher is not configured yet | A refusal saying no launch exists at that block. Configure the `launcher` block in `deployments/networks.json`, redeploy, and run it again. |

Afterwards, **03 Rulings** shows the reading in the docket with its outcome, reason and what it changed.

## 4. Replace the address

| Step | What you should see |
| --- | --- |
| Paste a short string into **Contract address** and apply | The panel refuses it: an address needs `0x` and 40 hexadecimal digits. Nothing is sent. |
| Paste a different valid address and apply | The ledger reads that contract instead, and the panel says *an address entered in the connection panel*. |
| Press **Reset** | The deployment record applies again and the panel says so. |
| Reload the page | The address you typed is still there; **Forget the address typed here** clears it. |

## 5. Operations and refusals

In **04 Account**, try each operation card. Every refusal is a sentence you can act on:

| Attempt | What you should see |
| --- | --- |
| Press any operation with no wallet connected | *Connect a wallet first* — the interface holds no key of its own |
| Deposit or withdraw with a connected wallet | A wallet popup asks for the signature; the fee distribution is attached before it is sent |
| Bond from a wallet that did not launch the token | *Only the wallet that launched this token can bond it.* |
| Bond a claim that is not linked | *Only a linked claim can be bonded.* |
| Challenge your own claim | *The team cannot challenge its own link.* |
| Settle before the second reading opens | *There is no open challenge to settle*, or the time the reading opens. |
| Act on a token with no reading | *There is no reading for this token yet: run a check first.* |

## 6. States and presentation

| Check | What you should see |
| --- | --- |
| Stop the network and press **Refresh** | A red panel explaining the ledger could not be read, with a *Try again* button. |
| First load | Ruled skeleton lines instead of an empty table. |
| Verdict stamps | A rotated seal: green *Linked*, red *Not linked*, ochre *Challenged*, grey *Unclear*. |
| Narrow window | The rail moves above the content; the ledger scrolls sideways with its header. |
| Reduced motion enabled | No stamp press, no row stagger; everything appears at once. |
| Every figure | Right-aligned, tabular, in GEN. |

## 7. Without a database

```bash
env -u DATABASE_URL npm run build && env -u DATABASE_URL npm start
```

The application starts, the ledger reads the contract, and `/api/health` reports `database: false`. The read cache
and the action log are skipped; no page shows an error because of it.

## 8. Sample boards and the wallet

Signing is wallet-only: MetaMask or OKX, never a plugin and never a key on the server.

| Step | What you should see |
| --- | --- |
| Press **Load sample** in *02 Open a reading* | A list of boards, each with what it fills and what the contract is expected to answer. |
| Pick *Read a known address* | The empty fields fill with this deployment's contract, block and explorer page. Fields you typed are untouched. |
| Press **Load sample** again after filling everything | The note says nothing was overwritten. |
| Press **Connect MetaMask** (or **Connect OKX Wallet**, when both are installed) in the rail | The wallet asks for an account, is switched to this network, and the rail shows the wallet name, the account, its balance and **Top up fees**. |
| Press **Top up fees** | The balance rises when it is below what a transaction costs, and the note says the address can pay for a transaction. |
| Run a reading with the wallet connected | A wallet popup asks for the signature; the transaction carries a fee distribution, so it never fails for want of GEN. |
| Press an operation with the wallet disconnected | *Connect a wallet first* — nothing is sent. |
| No wallet installed | The rail says so; reading the ledger still works without one. |

Record the results in a copy of `templates/manual-test-checklist.md`.

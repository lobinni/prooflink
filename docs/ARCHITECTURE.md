# Architecture

## The contract

`contracts/proof_link.py` is one GenLayer contract with four layers, in this order:

### 1. Reading (pure functions)

| Function | Responsibility |
| --- | --- |
| `decode_launch` | Turns one launch log into token, launch wallet, configuration id, transaction and metadata URI. Reads topics and data only. |
| `parse_data_uri` | `data:` URIs, base64 or percent-encoded. |
| `host`, `on_site` | Normalises hosts; a page qualifies when it is the claimed host or a subdomain of it. |
| `handle`, `claims` | Normalises claimed social accounts out of the metadata. |
| `page_parts` | Title, visible text, and the X / Telegram accounts the page links to. |
| `snippets` | At most three passages of ±400 characters around the token address. |
| `role_of` | The single role word in a model answer, or `OTHER`. |
| `outcome` | Maps a reading to `LINKED`, `NOT_LINKED`, `UNCLEAR` or `REFUSED` with a reason. |
| `agree` | Whether a validator accepts a leader's reading. |

These functions decide every fact that can be decided without a model, which is why validators can be made to
agree exactly.

### 2. One reading

`read_link` runs inside a nondeterministic block: it queries the launch log over the RPC, fetches the metadata,
renders the page, and asks the model only when the address is actually on the page. `_reading` then runs the
leader's reading and each validator's own reading through `gl.vm.run_nondet`, accepting the leader only when the
code-decided fields match and the outcome matches. In a plain `check` an `UNCLEAR` leader is also accepted, because
there it changes nothing; in `challenge` and `settle` every outcome has consequences, so the outcomes must be
identical.

### 3. State

One `Link` record per token, in a `TreeMap`, plus `order` (first-checked order), `rulings` (one JSON record per
reading) and `owed` (credit per address). Totals: `held_total` (bonds plus stakes of open challenges),
`owed_total`, `withdrawn_total`. The contract's balance is always `held + owed`.

| Field | Meaning |
| --- | --- |
| `status` | `LINKED`, `NOT_LINKED`, `UNCLEAR`, `CHALLENGED`. |
| `bond`, `unbond_after` | The team's bond and the moment its exit wait ends. |
| `challenger`, `stake`, `challenge_until`, `settle_tries` | The open challenge, if any. |
| `x_linked`, `tg_linked` | Whether the page links the accounts the launch claims. |

### 4. Entry points

Writes: `deposit`, `withdraw`, `check`, `bond`, `unbond`, `release`, `challenge`, `settle`.
Views: `get_link`, `list_links`, `list_rulings`, `stake_for`, `credit_of`, `totals`. Lists return at most 25 items.

GEN only enters through `deposit` and only leaves through `withdraw`, to the caller. Bonds and stakes are moved
between credit balances, so a transaction that needs a reading never carries value.

## Rules worth stating twice

- **A bonded link changes only through a challenge**, except that a bonded `UNCLEAR` link becomes `LINKED` again on
  a reading that finds the page presenting the token.
- **A page that renders text without the address does not name it**, however short the page is. Only a page that
  renders no text at all is unclear. This is what stops a team from holding a challenge open by cutting its page
  down.
- **Unclear readings never restore a link.** After five unclear second readings the challenger gets the stake back
  and the link becomes `UNCLEAR`, not `LINKED`, with its bond still held, challengeable again.
- **Two readings, two hours apart.** `challenge_until` is two hours after the challenge; `unbond_after` is two days
  after `unbond`. Both periods start when the transaction is sent, so a transaction waiting in the queue never
  costs anyone a right.

## The web application

```
browser ── src/components ── fetch ── src/app/api/* ── genlayer-js ── network RPC ── contract
                                     │
                                     └── Drizzle ── PostgreSQL (read cache and action log)
```

- `src/lib/config.ts` is the only place that resolves a contract address: an address typed into the connection
  panel (browser storage), then `NEXT_PUBLIC_CONTRACT_ADDRESS`, then the active entry of
  `deployments/deployments.json`.
- `src/lib/genlayer.ts` builds the client, applies a time limit and a retry to every read, and decodes the JSON the
  contract returns.
- `src/lib/registry.ts` turns raw view results into the shapes the interface renders, and is what the automated
  tests exercise.
- API routes are the only server-side callers, so the RPC endpoint stays off the browser; they only ever read.
  Writes are signed in the browser by the visitor's wallet (MetaMask or OKX) — the application holds no key.

## Configuration block in the contract

The lines between `# @config:start` and `# @config:end` hold the launch RPC, chain id, factory and event topic.
`scripts/deploy.mjs` rewrites that block from `deployments/networks.json` before deploying, and
`scripts/verify-code.mjs` recomputes it to confirm the deployed code still matches. Changing networks therefore
means changing one JSON file and redeploying — not editing contract logic.

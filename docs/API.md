# HTTP surface

The interface talks to three routes. All of them are read-mostly, all of them accept a `contract` parameter so the
operator can point them at any deployment, and all of them answer with JSON that carries prose — never with chain
payloads or source.

## `GET /api/config`

The resolved connection settings.

| Field | Meaning |
| --- | --- |
| `configured` | Whether a usable contract address was found |
| `source` | `override`, `environment`, `deployment` or `none` |
| `address` | The address in use, empty when not configured |
| `network` | Key, label, chain id, RPC, explorer and native currency |
| `launcher` | The launch source the contract was deployed with |
| `fetchedAt` | When this answer was produced |

## `GET /api/registry`

| Parameter | Meaning |
| --- | --- |
| `view` | `links` (default) or `rulings` |
| `token` | Required for `rulings`, optional for `links` to fetch one link |
| `start` | Offset into the list, newest first |
| `limit` | Page size, capped at 25 |
| `contract` | Address override for this request |

Answers:

- `200` with `{ total, links }` or `{ total, rulings }` or `{ link }`, plus `fetchedAt` and `cached`.
- `400` for a malformed parameter.
- `503` with a prose error when no address is configured or the network could not be read.

Responses are cached for 15 seconds at the edge and written to PostgreSQL, so repeated visits do not consume the
RPC's read budget.

## `GET /api/samples`

The boards a visitor can load into empty form fields. Placeholders in `samples/boards.json` are replaced with the
active deployment, and when a launcher is configured the newest real launch is read from the chain and written into
its board.

Answers `200` with `{ contract, network, launcherConfigured, boards }`, or `503` when no contract address is
configured. Boards carry inputs only — never results.

## `POST /api/faucet`

Body: `{ "address": "0x…", "network": "studio" }`.

Checks the balance of an address, tops it up from the network faucet when it is below what a transaction costs, and
answers `{ address, balance, funded, enough, note }`. Called before every signed write so a transaction always has
GEN for its fee distribution; one top-up per address every ten minutes.

## Signing

Every write is signed in the browser by the visitor's own wallet — **MetaMask or OKX** — through `src/lib/wallet.ts`:

1. The wallet is asked for an account and switched to the network of the deployment (added if it is missing).
2. The fee distribution is estimated and attached to the transaction, so it always carries the GEN to pay for it.
3. The wallet is topped up through `POST /api/faucet` when its balance falls below what a transaction costs.
4. The receipt is waited on, and the contract's answer — including a refusal — is shown as a sentence.

There is no plugin, no snap and no server key in the interface: a call without a connected wallet is refused with a
sentence that says so. Reads are proxied through `/api/registry` so the network's read budget stays free for other
applications; writes go from the browser straight to the network.

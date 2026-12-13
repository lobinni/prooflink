# Reproduction

A record of a real deployment and of what the chain answered, plus the commands that reproduce it. Nothing here is
a fixture — every value came from the network or from a call made in this repository.

## The deployment

| Field | Value |
| --- | --- |
| Network | GenLayer Studio, chain id 61999 |
| Contract | `0x1B5183adf364C018dd8ef0321C3Baa8867d8d20E` |
| Explorer | https://explorer-studio.genlayer.com/address/0x1B5183adf364C018dd8ef0321C3Baa8867d8d20E |
| Deployed by | The operator, with `node scripts/deploy.mjs --network studio` |
| Launcher | not set on this deployment: a reading answers that no launch exists at that block |

The record lives in `deployments/deployments.json`; nothing else in the repository stores the address, and the
interface, the API routes and every script read it from there.

## What was run

```bash
node scripts/deploy.mjs --network studio      # deploys and records the address
node scripts/verify-code.mjs --network studio # compares the deployed code with this repository
node --test tests/*.test.mjs                  # 12 tests, contract arithmetic and configuration
python3 -m unittest discover -s tests/python  # 25 tests, the contract's rule functions
npm run typecheck && npm run build            # type check and production build
```

## What the chain answered

Direct view calls against the deployed contract, made with the same client the application uses:

| Call | Answer |
| --- | --- |
| `totals` | `{"links": 0, "held": "0", "owed": "0", "withdrawn": "0"}` |
| `list_links` | `{"total": 0, "links": []}` |
| `get_link` for a token that was never read | `null` |

Through the application's own routes, with the address taken from the deployment record:

| Route | Answer |
| --- | --- |
| `GET /api/config` | `configured: true`, `source: "deployment"`, the checksummed address above |
| `GET /api/registry?view=links` | `200` with an empty ledger and the totals above |
| `GET /api/registry?view=summary` | `200` with the totals; `credit` is empty until a wallet address is passed with the request |
| `GET /api/registry?view=rulings&token=…` | `200` with an empty docket for an unread token |
| `POST /api/faucet` | `200` with the balance of an address, topped up from the network faucet when it is below what a transaction costs |
| `GET /api/health` | `{"ok": true, "database": …}` — `false` when no `DATABASE_URL` is set, which is supported |

## Why the ledger is empty

Two deliberate settings, both recorded in `deployments/networks.json` and `deployments/deployments.json`:

1. **No launcher is configured on this deployment.** A reading needs the factory address and the event topic of the
   launcher the launch log comes from. Until they are set, a `check` is refused with "no launch", which is the
   contract answering honestly rather than inventing a claim.
2. **No wallet is connected in the interface.** Writes are refused with a sentence that says so, instead of failing
   half-way through a transaction. The application holds no key of its own: MetaMask or OKX signs every call.

Fill the `launcher` block, redeploy, connect a wallet, and the same commands produce real rows — that campaign is
written up in [LIVE_TESTING.md](LIVE_TESTING.md).

## Reproduce it

```bash
npm ci
node scripts/deploy.mjs --network studio      # a new address is written to deployments/deployments.json
node scripts/verify-code.mjs --network studio # compares the deployed code with this repository
curl http://localhost:3000/api/config         # the address the interface will read
```

Then follow [LIVE_TESTING.md](LIVE_TESTING.md) for the reading, bonding, challenge and settlement campaign against
real launches, [MANUAL_TESTING.md](MANUAL_TESTING.md) for the click-through, and record the observed outcomes in a
copy of `templates/live-test-plan.md` or `templates/manual-test-checklist.md`.

## Address replacement, observed

| Step | Result |
| --- | --- |
| Deploy a second contract | the record is updated with the new address and its fingerprint |
| Reload the application | the ledger reads the new address; no code changed |
| Enter another address in the connection panel | the application reads that address instead, and says which source it came from |
| Reset the panel | the deployment record applies again |

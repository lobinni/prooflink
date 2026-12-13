# Deployment

## Deploying the contract

```bash
node scripts/deploy.mjs --network studio
```

What happens:

1. `deployments/networks.json` supplies the RPC and the launcher for the chosen network.
2. The marked configuration block at the top of `contracts/proof_link.py` is rewritten with those launcher values.
3. The rewritten source is deployed, the receipt is waited on, and the contract address is written into
   `deployments/deployments.json` together with a SHA-256 fingerprint of the exact source that was sent.
4. The address and the explorer link are printed.

Confirm the deployment:

```bash
node scripts/verify-code.mjs --network studio
```

## Replacing the contract address

There is exactly one place an address lives: `deployments/deployments.json`.

```json
{
  "network": "studio",
  "contract": "0xYourNewAddress",
  "deployedAt": "2026-01-01T00:00:00Z",
  "codeFingerprint": "sha256:..."
}
```

Save it and reload the application. Every read and write follows.

Three overrides exist, in this order:

| Order | Source | Where |
| --- | --- | --- |
| 1 | Address typed into the connection panel | Browser storage, per browser, cleared from the panel |
| 2 | `NEXT_PUBLIC_CONTRACT_ADDRESS` | Environment, for a fixed deployment |
| 3 | Active entry of `deployments/deployments.json` | Repository |

Scripts take `--contract 0x...` (or `CONTRACT_ADDRESS`) on top of the same record.

## Adding a network

1. Copy `templates/network.json` into `deployments/networks.json` under `networks`, give it a new `key`, and fill in
   the RPC, explorer, currency and launcher.
2. Deploy with `node scripts/deploy.mjs --network <key>`.
3. The interface lists every network in `deployments/networks.json`; no code changes.

## Environment variables

| Variable | Used by | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CONTRACT_ADDRESS` | Browser and API routes | Fixed contract address, beats the deployment record |
| `GENLAYER_API_KEY` | API routes | Reserved for networks that require an authenticated RPC |
| `GENLAYER_PRIVATE_KEY` | `scripts/live-run.mjs` | The signer for the command-line campaign only; the interface signs with MetaMask or OKX and never reads it |
| `DATABASE_URL` | API routes | PostgreSQL connection for the read cache and the action log |

The interface itself never signs with a key: every transaction is signed in the browser by MetaMask or OKX Wallet.
`GENLAYER_PRIVATE_KEY` is read only by the command-line scripts.

## Configuration of the launch source

The contract reads launches from the RPC, factory and event topic written into its configuration block at deploy
time. To move to another launcher: change it in `deployments/networks.json`, redeploy, verify, and the new address is
recorded automatically. No contract logic changes.

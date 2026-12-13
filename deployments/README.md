# Deployments

Two files, both plain JSON, and one rule: **the contract address lives here and nowhere else.**

| File | What it holds |
| --- | --- |
| `networks.json` | Every network the project can talk to: RPC endpoint, explorer, native currency and the launcher the contract reads its launch logs from. |
| `deployments.json` | The contract deployed on each network, when it was deployed, and a fingerprint of the code that was deployed. |

## How the address travels

1. `scripts/deploy.mjs` reads `networks.json`, rewrites the marked configuration block at the top of `contracts/proof_link.py` with that network's launcher settings, deploys the rewritten source, and writes the resulting contract address into `deployments.json`.
2. `scripts/verify-code.mjs` reads `deployments.json`, fetches the code that is actually on chain and compares it with the same rewritten source.
3. Every script (`scripts/live-run.mjs`, `scripts/find-launch.mjs`) takes `--contract <address>` as an override and otherwise reads `deployments.json`.
4. The web application resolves the address in this order: an address the operator typed into the connection panel (stored in the browser), then the environment variable `NEXT_PUBLIC_CONTRACT_ADDRESS`, then the active entry of `deployments.json`. One resolver, `src/lib/config.ts`, feeds the API routes and the interface alike.

## Replacing a contract address

Redeploy, then update exactly one field:

```json
{
  "network": "studio",
  "contract": "0xYourNewAddress",
  "deployedAt": "2026-01-01T00:00:00Z",
  "codeFingerprint": "sha256:..."
}
```

Save the file and reload the application. No component, route or script needs editing.

## Adding a network

Copy the object from `templates/network.json`, give it a new `key`, fill in the RPC, explorer and launcher, append it to `networks.json`, and deploy with `node scripts/deploy.mjs --network <key>`.

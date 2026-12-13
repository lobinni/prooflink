# Configuration

Everything the project can be configured with, where it lives, and which one wins. There is no other place to set a
value.

## The contract address

| Order | Source | Set by | Scope |
| --- | --- | --- | --- |
| 1 | Connection panel, field *Contract address* | The operator, in the browser | That browser, kept in local storage; **Reset** clears it |
| 2 | `NEXT_PUBLIC_CONTRACT_ADDRESS` | Environment variable | One deployment, all visitors |
| 3 | `deployments/deployments.json`, field `contract` | `scripts/deploy.mjs`, or by hand | The repository |

The resolver lives in `src/lib/config.ts` and is the only reader; the scripts use the same order in
`scripts/config.mjs` (`--contract`, then `CONTRACT_ADDRESS`, then the record). Addresses are normalised to their
checksum form, because the chain indexes contracts by checksum.

An address that is not `0x` followed by 40 hexadecimal digits is rejected rather than sent: the interface says so in
the panel, and the scripts stop before touching the network.

## The network

`deployments/networks.json`, one object per network:

| Field | Meaning |
| --- | --- |
| `key` | Identifier used by `--network`, by the panel and by the chain lookup |
| `label` | Name shown in the interface |
| `chainId` | Chain id, shown in the margin rail |
| `rpc` | Endpoint every read and write goes to |
| `explorer` | Base URL for transaction and address links |
| `nativeCurrency` | Unit shown next to figures |
| `faucet` | RPC method that tops an account up, where the network has one |
| `launcher` | The launch source the contract reads: RPC, chain id, factory address, event topic |

`default` in the same file picks the network used when none is asked for.

## The deployment

`deployments/deployments.json`:

| Field | Meaning |
| --- | --- |
| `active` | Network the application reads by default |
| `deployments[].network` | Which network this record belongs to |
| `deployments[].contract` | **The contract address** |
| `deployments[].deployedAt` | When it was deployed, if known |
| `deployments[].codeFingerprint` | SHA-256 of the source that was sent, written by the deploy script |
| `deployments[].launcher` | Launcher settings the contract was deployed with |
| `deployments[].note` | Why this deployment exists |

## The contract's own configuration

The lines between `# @config:start` and `# @config:end` at the top of `contracts/proof_link.py` hold `LAUNCH_RPC`,
`LAUNCH_CHAIN_ID`, `LAUNCH_FACTORY` and `LAUNCH_TOPIC`. `scripts/deploy.mjs` rewrites that block from the network's
`launcher` before deploying; `scripts/verify-code.mjs` recomputes it to confirm the deployed code still matches.
Changing launchers therefore means changing one JSON file and redeploying — never editing contract logic.

## Environment variables

| Variable | Read by | Required? | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_CONTRACT_ADDRESS` | Browser and API routes | No | Fixed contract address; beats the deployment record |
| `DATABASE_URL` | API routes | No | Enables the read cache and the action log; without it both are skipped and the application behaves identically |
| `CONTRACT_ADDRESS` | Scripts | No | Same precedence as the panel, for one command |
| `GENLAYER_PRIVATE_KEY` | `scripts/live-run.mjs` and other scripts | No | Signer for the command-line campaign only. The interface never reads it: it signs with the visitor's wallet |

## Wallet signing

The **Wallet** block in the margin rail is the only signer. When both MetaMask and OKX Wallet are installed, both are
listed and the visitor chooses; the choice is kept per browser under `prooflink.wallet`.

| Step | What happens |
| --- | --- |
| Connect | The wallet returns an account, then is switched to the network of the deployment (added if missing) |
| Before every write | The balance is checked and topped up through the network faucet when it is below what a transaction costs |
| Sign | The fee distribution is estimated and attached, and the wallet pops up for the signature |
| Top up fees | Tops the address up on demand and reports the new balance |

A call with no connected wallet is refused with a sentence that says so — the interface holds no key of its own.

## Samples

`samples/boards.json` is read by `GET /api/samples`; the **Load sample** button fills only the fields a form has
left empty. Placeholders resolve against the active deployment, so a board is correct after every redeploy.

## Health

`GET /api/health` answers `{"ok": true, "database": true|false}`. `database: false` means no `DATABASE_URL` is set
and the two optional features are off — the ledger itself is unaffected.

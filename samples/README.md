# Samples

Ready-to-fill inputs for calls against a **live** deployment. Nothing here is a result: a sample fills the empty
fields of a form, and what the contract then answers is read back from the chain.

## Boards — the Load sample button

`samples/boards.json` is served by `GET /api/samples` and shown by the **Load sample** button in *02 Open a reading*
and in *04 Account*. Choosing a board fills only the fields that are still empty.

| Board | Fills | Expected answer |
| --- | --- | --- |
| Read a known address | token, launch block, page | A refusal that says honestly there is no launch at that block, until a launcher is configured |
| A page outside the claimed website | token, launch block, page on another host | Refused: the page is not on the website the launch names |
| The newest launch on the configured launcher | token and block, read from the chain | A real reading: Linked, Not linked or Unclear |
| Credit for bonds and stakes | amount, token | Credit of 1 GEN in the account panel |

Placeholders `{{contract}}`, `{{explorer}}` and `{{network}}` are replaced with the active deployment when the
samples are served, so a board stays correct after a redeploy.

| File | Use |
| --- | --- |
| `checks.json` | The readings of one campaign: which launch, which block, which page, and what the contract is expected to answer. |
| `discovery.json` | Parameters for scanning a launcher's logs to find those launches in the first place. |
| `rulings.json` | The challenges of a campaign: which signer challenges, when settlement opens, what the second reading should decide. |

The `contract` field of each file is set to the active deployment in `deployments/deployments.json`; after a
redeploy, copy the new address across. Fields left empty are filled from the chain at run time.

## Filling them in

1. Run `node scripts/find-launch.mjs --network studio --from 0` and copy the token, block and metadata website it
   prints into `checks.json`.
2. Put the page you want checked — a page on the website the launch names — into the `page` field of that entry.
3. Run the campaign:

```bash
node scripts/live-run.mjs check --token <token> --block <block> --page <page>
node scripts/live-run.mjs bond --token <token> --amount 0.2
node scripts/live-run.mjs challenge --token <token>
node scripts/live-run.mjs settle --token <token>
```

4. Record the observed outcome next to the expected one, and keep the file with the run.

The same calls can be sent from the interface: connect **MetaMask** or **OKX Wallet** in the margin rail, load a
board into the empty fields, and the wallet signs. Arguments are validated before anything reaches the network. See
[../docs/API.md](../docs/API.md).

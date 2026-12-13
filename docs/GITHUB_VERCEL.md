# Publishing: GitHub and Vercel

Commands to push the repository to GitHub and to build it on Vercel **without a database URL**. Nothing here goes
into the README.

## 1. Push to GitHub

```bash
git init
git add .
git commit -m "ProofLink: contract, interface, docs and tests"
git branch -M main
git remote add origin https://github.com/<your-account>/<your-repo>.git
git push -u origin main
```

Pushing an existing repository instead:

```bash
git remote set-url origin https://github.com/<your-account>/<your-repo>.git
git push -u origin main --force-with-lease
```

Confirm what is tracked before committing: `.gitignore` excludes `.env`, `node_modules/`, `.next/`, `__pycache__/`
and `*.tsbuildinfo`, so no secret and no build output leaves your machine.

```bash
git status --short
git ls-files | grep -E "^\.env$|node_modules|\.next/" || echo "nothing sensitive tracked"
```

## 2. Build on Vercel, without a database

1. Go to [vercel.com](https://vercel.com) → **Add New → Project** → **Import** the repository.
2. Vercel detects **Next.js**. Keep the defaults:
   - Framework preset: `Next.js`
   - Build command: `npm run build`
   - Install command: `npm ci`
   - Output directory: leave empty (Vercel manages `.next`)
3. **Do not add `DATABASE_URL`.** It is optional: it only enables the read cache and the action log. Without it the
   ledger, the readings and the writes behave identically.
4. Optional environment variables (Environment → Add):

   | Variable | Value | Needed for |
   | --- | --- | --- |
   | `NEXT_PUBLIC_CONTRACT_ADDRESS` | `0x1B5183adf364C018dd8ef0321C3Baa8867d8d20E` | Pinning the interface to one contract for every visitor |

   Leave it unset and the application still runs: it falls back to `deployments/deployments.json`, which is
   committed. No server key exists — every transaction is signed in the browser by MetaMask or OKX Wallet.
5. **Deploy.**

### With the Vercel CLI instead

```bash
npm i -g vercel
vercel link
vercel --prod
```

No `DATABASE_URL` is passed; the build does not need it.

## 3. Verify the deployment

```bash
curl https://<your-domain>/api/health          # {"ok":true,"database":false,...}
curl https://<your-domain>/api/config          # configured:true, source, address, network
curl "https://<your-domain>/api/registry?view=links"
```

Then open the site: the connection panel should say *Reading the address from the deployment record* (or *the
environment variable*, if you set `NEXT_PUBLIC_CONTRACT_ADDRESS`), and section 01 should show either the live ledger
or *Nothing has been read yet*.

## 4. Changing the contract later

Redeploy with `node scripts/deploy.mjs`, commit the updated `deployments/deployments.json`, and push. Vercel picks
the new address up on the next deployment — no code changes, no new environment variable (unless you pinned one,
in which case update that single value).

If you set `NEXT_PUBLIC_CONTRACT_ADDRESS`, remember it is baked in at build time: change it in the Vercel project
settings and redeploy, or remove it to fall back to the committed record.

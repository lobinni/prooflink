# Live test plan

Copy this file next to the deployment record and fill it in while you run. Every row is executed against the
deployed contract with real data; nothing is simulated.

| Field | Value |
| --- | --- |
| Network | |
| Contract address | |
| Launcher factory | |
| Signer (team) | |
| Signer (challenger) | |
| Started at | |

## 1. Reading a real launch

| # | Call | Token / block / page | Expected | Observed | Transaction |
| --- | --- | --- | --- | --- | --- |
| 1.1 | `check` on a launch whose site presents the address | | `LINKED` | | |
| 1.2 | `check` on a launch whose site never mentions the address | | `NOT_LINKED`, "the token address is not on the page" | | |
| 1.3 | `check` with a page outside the claimed website | | refused: "the page is not on the website the launch names" | | |
| 1.4 | `check` with a block that has no launch | | refused: no launch | | |
| 1.5 | `check` with the same token and a different launch block | | refused: launched in another block | | |

## 2. Bonding

| # | Call | Expected | Observed | Transaction |
| --- | --- | --- | --- | --- |
| 2.1 | `deposit` from the team signer | credit equals the deposit | | |
| 2.2 | `bond` from a signer that is not the launch wallet | refused: only the launch wallet | | |
| 2.3 | `bond` below 0.1 GEN | refused: minimum bond | | |
| 2.4 | `bond` 0.2 GEN from the launch wallet on a `LINKED` link | bond recorded, credit reduced, `held` grown | | |
| 2.5 | `bond` on a link that is not `LINKED` | refused: only a linked link | | |

## 3. Challenge and settlement

| # | Call | Expected | Observed | Transaction |
| --- | --- | --- | --- | --- |
| 3.1 | `challenge` from the launch wallet itself | refused: the team cannot challenge its own link | | |
| 3.2 | `challenge` while the page still names the token | dismissed, stake paid to the team's credit | | |
| 3.3 | `challenge` after the page stopped naming the token | `CHALLENGED`, stake held, settlement opens in two hours | | |
| 3.4 | `settle` before `challenge_until` | refused: the second reading opens later | | |
| 3.5 | `settle` while the page still does not name the token | upheld: challenger takes stake and bond, link `NOT_LINKED` | | |
| 3.6 | `settle` after the page was restored | dismissed: stake back to the challenger, link stands | | |
| 3.7 | `settle` five times with an unreadable page | stake returned, link `UNCLEAR`, bond still held and challengeable | | |

## 4. Exiting

| # | Call | Expected | Observed | Transaction |
| --- | --- | --- | --- | --- |
| 4.1 | `unbond` from the launch wallet | wait ends in two days | | |
| 4.2 | `release` during the wait | refused | | |
| 4.3 | `release` on a challenged link | refused: settle first | | |
| 4.4 | `release` after the wait on a `LINKED` link | bond back to the team's credit, `held` reduced | | |
| 4.5 | `withdraw` | GEN returned to the caller, `withdrawn` grown | | |

## 5. Books

| Check | Expected | Observed |
| --- | --- | --- |
| Contract balance | equals `held + owed` after every step | |
| `totals` | `links` equals the number of readings recorded | |
| Interface | ledger, docket and account panel show the same readings | |

## 6. Address replacement

| Step | Expected | Observed |
| --- | --- | --- |
| Deploy a second contract | new address recorded in `deployments/deployments.json` | |
| Reload the interface | the ledger now reads the new address, no code change | |
| Enter another address in the connection panel | the ledger reads that address instead | |
| Clear the override | the deployment record applies again | |

# Manual test checklist

Copy beside the deployment you are testing. One line per check: what was done, what was seen, pass or fail.

| Field | Value |
| --- | --- |
| Deployment address | |
| Network | |
| Tested by | |
| Date | |
| Browser | |

## Checks

| # | Check | Expected | Observed | Pass |
| --- | --- | --- | --- | --- |
| 1 | Open the application | Masthead, five numbered sections, connection panel showing the address source | | |
| 2 | `GET /api/config` | `configured: true`, checksummed address, network, chain id | | |
| 3 | `GET /api/registry?view=links` | `200` with `total`, `links`, `totals` | | |
| 4 | Reload the registry within 15 seconds | `cached: true` | | |
| 5 | `GET /api/health` | `ok: true`, `database` true or false | | |
| 6 | Ledger with no readings | *Nothing has been read yet*, no fabricated rows | | |
| 7 | Run a reading on a real launch | Stamped verdict, reason, bond, stake, time; new row in the ledger | | |
| 8 | Refused reading | A red sentence quoting the refusal, no transaction sent | | |
| 9 | Docket of that token | The reading listed with outcome, reason and change | | |
| 10 | Apply a malformed address in the panel | Refused with an explanation, nothing sent | | |
| 11 | Apply another valid address | The ledger reads that contract; panel says *an address entered in the connection panel* | | |
| 12 | Reset the panel | The deployment record applies again | | |
| 13 | Press an operation with no wallet connected | *Connect a wallet first*, nothing sent | | |
| 14 | Bond from a wallet that did not launch | *Only the wallet that launched this token can bond it.* | | |
| 15 | Challenge the team's own claim | *The team cannot challenge its own link.* | | |
| 16 | Settle before the second reading opens | Refused with the time the reading opens | | |
| 17 | Network unavailable, press Refresh | Red panel with *Try again* | | |
| 18 | Narrow viewport | Rail above content, ledger scrolls with its header | | |
| 19 | Reduced motion | No stamp press, no row stagger | | |
| 20 | Build without `DATABASE_URL` | Builds, starts, `database: false`, no page errors | | |

## Result

| | |
| --- | --- |
| Checks passed | |
| Checks failed | |
| Notes | |

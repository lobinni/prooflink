# Automated testing

Everything below runs without a network and without a chain. The other two kinds of testing are documented
separately: the click-through in [MANUAL_TESTING.md](MANUAL_TESTING.md) and the live campaign in
[LIVE_TESTING.md](LIVE_TESTING.md), with the checklist templates in `../templates/`.

## 1. Contract rules (Python, standard library only)

```bash
python3 -m unittest discover -s tests/python -v
```

`tests/python/test_rules.py` exercises the rule functions of `contracts/proof_link.py` directly: host and site
matching, social handle normalisation, page extraction, passage selection, the outcome table for every reading
state, and the acceptance rule a validator applies to a leader's reading. They are pure functions, so they are
tested without a VM.

## 2. Contract state machine and configuration (JavaScript)

```bash
node --test tests/*.test.mjs
```

`tests/rules.test.mjs` mirrors the bond, challenge and settlement arithmetic of the contract — stake sizing, held
totals, credit movement on a dismissal, on an upheld challenge, and after five unclear second readings — and checks
that the books always balance (`held + owed` never drifts). `tests/config.test.mjs` checks that the network
registry and the deployment record carry the fields the application reads, that the address resolver takes the
argument, then the environment variable, then the record, that a missing address is refused rather than invented,
and that no source file anywhere carries a contract address of its own.

## 3. Application

```bash
npm run typecheck
npm run build
```

## What is deliberately not mocked

There is no stub for the chain, the metadata or the page: a test that fakes a reading proves nothing about a
reading. The functions above are the ones that can be decided without a network, and the rest is covered by running
the contract live, which is what [LIVE_TESTING.md](LIVE_TESTING.md) walks through step by step.

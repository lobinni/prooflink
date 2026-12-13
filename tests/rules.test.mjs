// The bond, challenge and settlement arithmetic of contracts/proof_link.py, mirrored here so the numbers can be
// checked quickly: stake sizing, who pays whom, and that the books always balance.

import assert from "node:assert/strict";
import test from "node:test";

const GEN = 10n ** 18n;
const MIN_BOND = GEN / 10n; // 0.1 GEN
const MIN_STAKE = GEN / 100n; // 0.01 GEN
const STAKE_SHARE = 5n;
const MAX_SETTLE_TRIES = 5;

const stakeFor = (bond) => (bond / STAKE_SHARE > MIN_STAKE ? bond / STAKE_SHARE : MIN_STAKE);

function books() {
  const owed = new Map();
  const held = { bond: 0n, stake: 0n };
  let balance = 0n; // what the contract actually holds
  const credit = (who, amount) => owed.set(who, (owed.get(who) ?? 0n) + amount);
  const debit = (who, amount) => {
    const have = owed.get(who) ?? 0n;
    assert.ok(have >= amount, "credit is debited only up to what the account holds");
    owed.set(who, have - amount);
  };
  const owedTotal = () => [...owed.values()].reduce((sum, value) => sum + value, 0n);
  const assertBalanced = (label) => {
    assert.equal(balance, held.bond + held.stake + owedTotal(), `books balance after ${label}`);
  };
  return {
    held,
    owed,
    credit,
    debit,
    deposit(who, amount) {
      balance += amount;
      credit(who, amount);
      assertBalanced("deposit");
    },
    withdraw(who) {
      const amount = owed.get(who) ?? 0n;
      assert.ok(amount > 0n, "there is something to withdraw");
      owed.set(who, 0n);
      balance -= amount;
      assertBalanced("withdraw");
      return amount;
    },
    bond(who, amount, status) {
      assert.equal(status, "LINKED", "only a linked claim is bonded");
      assert.ok(amount >= MIN_BOND, "the bond has a floor");
      debit(who, amount);
      held.bond += amount;
      assertBalanced("bond");
    },
    /** A challenge that finds the page intact: the stake moves straight to the team. */
    dismiss(challenger, team, stake) {
      debit(challenger, stake);
      credit(team, stake);
      assertBalanced("dismissed challenge");
    },
    /** A challenge that finds the page broken: the stake is held until the second reading. */
    open(challenger, stake) {
      debit(challenger, stake);
      held.stake += stake;
      assertBalanced("open challenge");
    },
    /** The second reading finds the page still without the address: challenger takes stake and bond. */
    uphold(challenger, team, stake) {
      const bond = held.bond;
      held.stake -= stake;
      held.bond = 0n;
      credit(challenger, stake + bond); // the challenger takes the stake and the bond
      assertBalanced("upheld challenge");
      void team;
    },
    /** The second reading finds the page restored: the stake goes back, the bond stays. */
    dismissSettle(challenger, stake) {
      held.stake -= stake;
      credit(challenger, stake);
      assertBalanced("dismissed settlement");
    },
    /** One unclear second reading: nothing moves, and the books still balance. */
    unclear() {
      assertBalanced("unclear second reading");
    },
    /** Five unclear readings have passed: the stake returns, the bond stays held. */
    giveUp(challenger, stake) {
      held.stake -= stake;
      credit(challenger, stake);
      assertBalanced("unclear challenge");
    },
    bondBack(team, amount) {
      held.bond -= amount;
      credit(team, amount);
      assertBalanced("released bond");
    },
  };
}

test("a challenge stakes a fifth of the bond, with a floor", () => {
  const bond = (GEN * 2n) / 5n; // 0.4 GEN
  assert.equal(stakeFor(bond), bond / 5n); // a fifth of the bond
  assert.equal(stakeFor(MIN_BOND), MIN_BOND / 5n); // 0.1 GEN bond -> 0.02 GEN
  assert.equal(stakeFor(GEN / 50n), MIN_STAKE); // a tiny bond still stakes the 0.01 GEN floor
});

test("a challenge dismissed while the page still names the token pays the team", () => {
  const b = books();
  const team = "0xteam";
  const challenger = "0xrival";
  b.deposit(team, GEN);
  b.deposit(challenger, GEN);
  b.bond(team, GEN / 5n, "LINKED"); // 0.2 GEN
  const stake = stakeFor(GEN / 5n);
  b.dismiss(challenger, team, stake);
  assert.equal(b.owed.get(team), GEN - GEN / 5n + stake);
  assert.equal(b.owed.get(challenger), GEN - stake);
  assert.equal(b.held.bond, GEN / 5n);
  assert.equal(b.held.stake, 0n);
});

test("a challenge that finds the page broken holds the stake, then pays it and the bond to the challenger", () => {
  const b = books();
  const team = "0xteam";
  const challenger = "0xrival";
  b.deposit(team, GEN);
  b.deposit(challenger, GEN);
  b.bond(team, GEN / 5n, "LINKED");
  const stake = stakeFor(GEN / 5n);
  b.open(challenger, stake);
  assert.equal(b.held.stake, stake);
  assert.equal(b.held.bond, GEN / 5n);

  const before = b.owed.get(challenger);
  b.uphold(challenger, team, stake);
  assert.equal(b.owed.get(challenger), before + stake + GEN / 5n, "stake and bond go to the challenger");
  assert.equal(b.held.stake, 0n);
  assert.equal(b.held.bond, 0n);
});

test("a second reading that finds the page restored returns the stake and keeps the bond", () => {
  const b = books();
  const team = "0xteam";
  const challenger = "0xrival";
  b.deposit(team, GEN);
  b.deposit(challenger, GEN);
  b.bond(team, GEN / 5n, "LINKED");
  const stake = stakeFor(GEN / 5n);
  b.open(challenger, stake);
  b.dismissSettle(challenger, stake);
  assert.equal(b.owed.get(challenger), GEN);
  assert.equal(b.held.bond, GEN / 5n);
  assert.equal(b.held.stake, 0n);
});

test("five unclear readings return the stake and leave the bond held", () => {
  const b = books();
  const team = "0xteam";
  const challenger = "0xrival";
  b.deposit(team, GEN);
  b.deposit(challenger, GEN);
  b.bond(team, GEN / 5n, "LINKED");
  const stake = stakeFor(GEN / 5n);
  b.open(challenger, stake);
  for (let i = 0; i < MAX_SETTLE_TRIES - 1; i++) b.unclear();
  b.giveUp(challenger, stake);
  assert.equal(b.owed.get(challenger), GEN, "the stake came back");
  assert.equal(b.held.bond, GEN / 5n, "the bond is still held");
  assert.equal(b.held.stake, 0n);
});

test("an exit waits, then returns the bond to the team", () => {
  const b = books();
  const team = "0xteam";
  b.deposit(team, GEN);
  b.bond(team, GEN / 5n, "LINKED");
  b.bondBack(team, GEN / 5n);
  assert.equal(b.held.bond, 0n);
  assert.equal(b.owed.get(team), GEN);
  assert.equal(b.withdraw(team), GEN);
  assert.equal(b.owed.get(team), 0n);
});

test("credit is never spent twice", () => {
  const b = books();
  b.deposit("0xteam", MIN_BOND);
  b.bond("0xteam", MIN_BOND, "LINKED");
  assert.throws(() => b.bond("0xteam", MIN_BOND, "LINKED"), /credit/);
});

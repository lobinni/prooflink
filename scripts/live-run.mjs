// Runs real calls against a deployed ProofLink contract: readings, bonds, challenges, settlements and the credit
// account of the signer. Nothing here is simulated; every call goes to the network named in deployments.
//
//   node scripts/live-run.mjs list
//   node scripts/live-run.mjs check   --token 0x... --block 123456 --page https://example.org/token
//   node scripts/live-run.mjs deposit --amount 1
//   node scripts/live-run.mjs bond    --token 0x... --amount 0.2
//   node scripts/live-run.mjs challenge --token 0x...
//   node scripts/live-run.mjs settle  --token 0x...
//   node scripts/live-run.mjs unbond | release | withdraw --token 0x...
//   node scripts/live-run.mjs rulings --token 0x...
//
// Options: --network <key>, --contract 0x..., --key <signer key>. Without --key a fresh signer is created and,
// on networks with a faucet, funded; set GENLAYER_PRIVATE_KEY to reuse one.

import { arg, resolveContract } from "./config.mjs";
import { account, balance, client, fund, gen, network, read, write } from "./studio.mjs";

const command = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "list";
const token = arg("token");
const page = arg("page");
const block = arg("block");
const amount = arg("amount");
const contract = resolveContract(network(arg("network")), arg("contract"));

const net = network(arg("network"));
const acct = account();
const c = client(net, acct);

const asObject = (value) => {
  try {
    return JSON.parse(String(value));
  } catch {
    return null;
  }
};

const stamp = (iso) => (iso ? String(iso).replace("T", " ").slice(0, 19) : "—");
const short = (value, size = 10) => (value ? `${String(value).slice(0, size)}…` : "—");

async function needCredit(amountWei) {
  const credit = BigInt(await read(c, contract, "credit_of", [acct.address]));
  if (credit < amountWei) {
    throw new Error(`the signer holds ${gen(credit)} GEN of credit; deposit first with --amount`);
  }
}

async function main() {
  console.log(`${net.label} · contract ${contract}`);
  let onHand = await balance(net, acct.address);
  if (onHand === 0n && !process.env.GENLAYER_PRIVATE_KEY && net.faucet) {
    await fund(net, acct.address, 10);
    onHand = await balance(net, acct.address);
  }
  console.log(`signer ${acct.address} · balance ${gen(onHand)} GEN`);

  if (command === "list" || command === "status") {
    const totals = asObject(await read(c, contract, "totals", [])) || {};
    const listing = asObject(await read(c, contract, "list_links", [arg("start", "0"), "25"])) || { links: [] };
    console.log(`links ${totals.links ?? 0} · held ${gen(totals.held ?? 0)} GEN · credit owed ${gen(totals.owed ?? 0)} GEN · withdrawn ${gen(totals.withdrawn ?? 0)} GEN`);
    if (!listing.links.length) {
      console.log("no readings recorded yet: run a check against a real launch first");
      return;
    }
    for (const l of listing.links) {
      console.log(
        `${l.status.padEnd(11)} ${short(l.token, 14)} bond ${gen(l.bond).padStart(8)} GEN  stake ${gen(l.stake_for).padStart(7)} GEN  ${l.website || "no website"}  checked ${stamp(l.checked_at)}`,
      );
      if (l.reason) console.log(`             ${l.reason}`);
    }
    return;
  }

  if (command === "rulings") {
    const data = asObject(await read(c, contract, "list_rulings", [requireToken(), arg("start", "0"), "25"])) || { rulings: [] };
    console.log(`${data.total ?? 0} ruling(s) for ${token}`);
    for (const r of data.rulings) {
      console.log(`#${r.n} ${r.kind} ${stamp(r.at)} by ${short(r.by, 12)} → ${r.outcome}: ${r.reason} (${r.change})`);
    }
    return;
  }

  if (command === "credit") {
    const who = arg("address", acct.address);
    console.log(`credit of ${who}: ${gen(await read(c, contract, "credit_of", [who]))} GEN`);
    return;
  }

  if (command === "deposit" || command === "withdraw") {
    if (command === "deposit") {
      const value = BigInt(Math.round(Number(amount || "1") * 1e18));
      const row = await write(c, contract, "deposit", [], value);
      console.log(`deposit ${gen(value)} GEN · ${row.hash} · ${row.exec}`);
    } else {
      const row = await write(c, contract, "withdraw", []);
      console.log(`withdrew ${gen(row.returned ?? 0)} GEN · ${row.hash} · ${row.exec}`);
    }
    console.log(`credit now ${gen(await read(c, contract, "credit_of", [acct.address]))} GEN`);
    return;
  }

  if (command === "check") {
    if (!token || !block || !page) throw new Error("check needs --token, --block and --page");
    const row = await write(c, contract, "check", [token, String(block), page]);
    console.log(`check ${short(token, 14)} · ${row.hash} · ${row.exec}`);
    console.log(`  ${row.returned?.status ?? ""} ${row.returned?.reason ?? ""} (${row.returned?.change ?? ""})`);
    return;
  }

  if (command === "bond") {
    const value = BigInt(Math.round(Number(amount || "0.2") * 1e18));
    await needCredit(value);
    const row = await write(c, contract, "bond", [requireToken(), value]);
    console.log(`bonded ${gen(value)} GEN on ${short(token, 14)} · ${row.hash} · ${row.exec}`);
    return;
  }

  if (command === "challenge") {
    const stake = BigInt(await read(c, contract, "stake_for", [requireToken()]));
    await needCredit(stake);
    const row = await write(c, contract, "challenge", [requireToken()]);
    console.log(`challenge ${short(token, 14)} with a ${gen(stake)} GEN stake · ${row.hash} · ${row.exec}`);
    console.log(`  ${row.returned?.status ?? ""} ${row.returned?.reason ?? ""} (${row.returned?.change ?? ""})`);
    return;
  }

  if (command === "settle") {
    const row = await write(c, contract, "settle", [requireToken()]);
    console.log(`settle ${short(token, 14)} · ${row.hash} · ${row.exec}`);
    console.log(`  ${row.returned?.status ?? ""} ${row.returned?.reason ?? ""} (${row.returned?.change ?? ""})`);
    return;
  }

  if (command === "unbond" || command === "release") {
    const row = await write(c, contract, command, [requireToken()]);
    console.log(`${command} ${short(token, 14)} · ${row.hash} · ${row.exec} · ${row.returned ?? ""}`);
    return;
  }

  throw new Error(`unknown command "${command}"`);
}

function requireToken() {
  if (!/^0x[0-9a-fA-F]{40}$/.test(token || "")) throw new Error("this command needs --token 0x...");
  return token;
}

main().catch((err) => {
  console.error(String(err?.message || err));
  process.exit(1);
});

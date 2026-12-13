// Shared helpers for the live scripts: one client per network, funded accounts, retried reads and writes.

import { createClient, createAccount, generatePrivateKey } from "genlayer-js";
import { localnet, studioDevnet, studionet, testnetAsimov, testnetBradbury, testnetClarke } from "genlayer-js/chains";
import { arg, resolveNetwork } from "./config.mjs";

const CHAINS = { localnet, studioDevnet, studionet, testnetAsimov, testnetBradbury, testnetClarke };
const TRANSIENT =
  /rate limit|Unexpected token '<'|not valid JSON|fetch failed|ECONNRESET|socket hang up|50[234]|server busy|execution slots|retry later|JSON-RPC protocol|timed out/i;

export const GEN = 10n ** 18n;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function network(key) {
  const net = resolveNetwork(key || arg("network"));
  const chain = CHAINS[net.key] ?? CHAINS.studionet;
  return { ...net, chain };
}

export function account() {
  const hex = process.env.GENLAYER_PRIVATE_KEY || arg("key");
  return createAccount(hex && /^0x[0-9a-fA-F]{64}$/.test(hex) ? hex : generatePrivateKey());
}

export function client(net, acct) {
  return createClient({ chain: net.chain, endpoint: net.rpc, ...(acct ? { account: acct } : {}) });
}

export async function rpc(net, method, params) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(net.rpc, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      const body = await res.json();
      if (body.error) throw new Error(`${method}: ${body.error.message}`);
      return body.result;
    } catch (err) {
      if (attempt >= 4 || (err?.message || "").includes(": ")) throw err;
      await sleep(2000 * attempt);
    }
  }
}

export const balance = async (net, address) => BigInt(await rpc(net, "eth_getBalance", [address, "latest"]));

/** Studio and the localnet top an address up on request; other networks need a real faucet. */
export async function fund(net, address, genAmount = 10) {
  if (!net.faucet) throw new Error(`${net.label} has no faucet: fund ${address} yourself`);
  const amount = Number(genAmount) * 1e18; // the faucet takes a decimal figure, not wei as a BigInt
  await rpc(net, net.faucet, [address, amount]);
  await sleep(3000);
  return balance(net, address);
}

// Every transaction needs a fee distribution: how long each validator phase may take, in seconds.
const TIME = { check: 500n, challenge: 500n, settle: 500n };

export async function feesFor(c, functionName) {
  const allocation = TIME[functionName] ?? 120n;
  const est = await c.estimateTransactionFees({
    leaderTimeunitsAllocation: allocation,
    validatorTimeunitsAllocation: allocation,
  });
  return { distribution: est.distribution, feeValue: est.feeValue };
}

/** genlayer-js waits for the envelope; a timeout names a transaction that is already out. Never send it twice. */
export const sentHash = (err) => /Timed out while waiting for transaction with hash "(0x[0-9a-f]{64})"/i.exec(String(err?.message || err))?.[1];

export async function read(c, contract, functionName, args = []) {
  for (let attempt = 1; ; attempt++) {
    try {
      return String(await c.readContract({ address: contract, functionName, args }));
    } catch (err) {
      if (TRANSIENT.test(String(err?.message)) && attempt < 5) {
        await sleep(3000 * attempt);
        continue;
      }
      throw err;
    }
  }
}

export async function write(c, contract, functionName, args = [], value = 0n, { expectError = false } = {}) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      let hash;
      try {
        hash = await c.writeContract({ address: contract, functionName, args, value, fees: await feesFor(c, functionName) });
      } catch (err) {
        hash = sentHash(err);
        if (!hash) throw err;
        console.log(`  the send reported a timeout but the transaction exists: ${hash}`);
      }
      const receipt = await c.waitForTransactionReceipt({ hash, status: "ACCEPTED", retries: 1200, interval: 6000 });
      const leader = receipt?.consensus_data?.leader_receipt;
      const first = Array.isArray(leader) ? leader[0] : leader;
      const exec = first?.execution_result ?? "?";
      let returned = first?.result?.payload?.readable;
      try {
        returned = JSON.parse(returned);
      } catch {}
      const row = { call: functionName, args, hash, status: receipt.statusName ?? receipt.status_name ?? "ACCEPTED", exec, returned };
      if (expectError) {
        if (exec !== "ERROR") throw new Error(`${functionName} was expected to be refused but executed with ${exec}`);
        row.refused = typeof first?.result?.payload === "string" ? first.result.payload : "";
        return row;
      }
      if (exec !== "SUCCESS") throw new Error(`${functionName} executed with ${exec}`);
      return row;
    } catch (err) {
      if (TRANSIENT.test(String(err?.message)) && attempt < 4) {
        await sleep(5000 * attempt);
        continue;
      }
      throw err;
    }
  }
  throw new Error("unreachable");
}

export const gen = (wei) => (Number(wei) / 1e18).toFixed(4);

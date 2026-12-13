// Server-side reads. The interface signs with the visitor's own wallet, so this module never holds a key and never
// sends a transaction: it only asks the network what the contract currently says.

import { createClient } from "genlayer-js";
import {
  localnet,
  studioDevnet,
  studionet,
  testnetAsimov,
  testnetBradbury,
  testnetClarke,
} from "genlayer-js/chains";
import type { Connection } from "./config";

const CHAINS: Record<string, unknown> = {
  localnet,
  studioDevnet,
  studio: studionet,
  testnetAsimov,
  testnetBradbury,
  testnetClarke,
};

// The network answers with HTML sometimes, refuses connections while all execution slots are taken, and rate
// limits: all three pass on retry.
const TRANSIENT =
  /rate limit|Unexpected token '<'|not valid JSON|fetch failed|ECONNRESET|socket hang up|50[234]|server busy|execution slots|retry later|JSON-RPC protocol|timed out/i;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type AnyClient = any;

function chainFor(connection: Connection): AnyClient {
  return (CHAINS[connection.network.key] ?? studionet) as AnyClient;
}

export function clientFor(connection: Connection): AnyClient {
  if (!connection.network.rpc) throw new Error("This network has no RPC endpoint configured.");
  return createClient({
    chain: chainFor(connection),
    endpoint: connection.network.rpc as `0x${string}` | string,
  } as AnyClient);
}

function withTimeout<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

function translate(err: unknown): string {
  const message = String((err as Error)?.message || err || "");
  if (/server busy|execution slots|retry later/i.test(message))
    return "The network is busy right now; try again in a moment.";
  if (/could not resolve|fetch failed|ENOTFOUND|ECONNREFUSED|network/i.test(message))
    return "The network endpoint could not be reached.";
  if (/rate limit|429/i.test(message)) return "The network is rate limiting reads right now; try again shortly.";
  if (/timeout|did not answer/i.test(message)) return "The network did not answer in time.";
  if (/contract|abi|function/i.test(message)) return "The contract at this address does not answer as expected.";
  return message || "The network could not be read.";
}

/** One view call, retried on a transient error. Returns the string the contract produced. */
export async function readView(connection: Connection, functionName: string, args: unknown[] = []): Promise<string> {
  const client = clientFor(connection);
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const result = await withTimeout(
        client.readContract({ address: connection.address as `0x${string}`, functionName, args }),
        20000,
        "The network did not answer in time.",
      );
      return String(result);
    } catch (err) {
      lastError = err;
      if (!TRANSIENT.test(String((err as Error)?.message))) break;
      await sleep(800 * (attempt + 1));
    }
  }
  throw new Error(translate(lastError));
}

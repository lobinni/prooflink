// What each write takes and what it means, shared by the server routes and by the browser wallet path.
// No environment variable, no network call: this module is safe to bundle on either side.

import { toWei } from "./format";

export type ActionName =
  | "check"
  | "bond"
  | "unbond"
  | "release"
  | "challenge"
  | "settle"
  | "deposit"
  | "withdraw";

export type ArgShape = "token" | "tokenAmount" | "none";

export const ACTION_ARGS: Record<ActionName, ArgShape> = {
  check: "tokenAmount", // token, launch block, page url
  bond: "tokenAmount", // token, amount in GEN
  unbond: "token",
  release: "token",
  challenge: "token",
  settle: "token",
  deposit: "none", // value only
  withdraw: "none",
};

// Every transaction carries a fee distribution: how long each validator phase may take, in seconds. A reading
// fetches a log, a metadata document and a page, so those three take longer than the rest.
const PHASE_SECONDS: Record<string, bigint> = {
  check: BigInt(500),
  challenge: BigInt(500),
  settle: BigInt(500),
};

export const phaseSeconds = (action: string): bigint => PHASE_SECONDS[action] ?? BigInt(120);

/** Turns the interface's arguments into the ones the contract expects: GEN amounts become integer wei. */
export function toWeiAction(action: ActionName, args: unknown[]): unknown[] {
  if (action === "bond") return [args[0], toWei(String(args[1] ?? "0"))];
  if (action === "check") return [args[0], Number(args[1]), String(args[2])];
  if (action === "deposit") return [];
  return args;
}

export const isAddress = (value: unknown): value is string =>
  typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value);

/** Validates arguments before anything is sent, so a bad request never costs a fee. */
export function validateArgs(action: ActionName, args: unknown[]): string | "" {
  const shape = ACTION_ARGS[action];
  if (!shape) return "Unknown action.";
  if (shape === "none") return args.length === 0 ? "" : "This action takes no arguments.";
  if (shape === "token") return args.length === 1 && isAddress(args[0]) ? "" : "This action needs one token address.";
  if (action === "check") {
    const [token, block, page] = args;
    if (!isAddress(token)) return "A check needs the token address, the launch block and the page URL.";
    if (typeof block !== "number" && typeof block !== "string") return "The launch block must be a block number.";
    if (typeof page !== "string" || !/^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(page))
      return "The page must be an https address on the website the launch names.";
    return "";
  }
  if (action === "bond") {
    const [token, amount] = args;
    if (!isAddress(token)) return "A bond needs the token address and an amount.";
    if (typeof amount !== "string" || !/^\d+(\.\d+)?$/.test(amount)) return "The bond amount must be a number of GEN.";
    if (toWei(amount) <= BigInt(0)) return "The bond amount must be greater than zero.";
    return "";
  }
  return "Unknown action.";
}

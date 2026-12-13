// The browser side of a live call: an injected wallet (MetaMask, OKX, or any other) picks the network, holds the
// GEN for fees and signs. No plugin, no snap, no server key — the visitor's own wallet is the only signer.

import { createClient } from "genlayer-js";
import {
  localnet,
  studioDevnet,
  studionet,
  testnetAsimov,
  testnetBradbury,
  testnetClarke,
} from "genlayer-js/chains";
import { TransactionStatus } from "genlayer-js/types";
import { type ActionName, phaseSeconds, toWeiAction } from "./actions";

type Ethereum = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (accounts: string[]) => void) => void;
  removeListener?: (event: string, handler: (accounts: string[]) => void) => void;
  isMetaMask?: boolean;
  isOkxWallet?: boolean;
  providers?: Ethereum[];
};

const CHAINS: Record<string, unknown> = {
  studio: studionet,
  localnet,
  studioDevnet,
  testnetAsimov,
  testnetBradbury,
  testnetClarke,
};

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** The network a deployment lives on, as the wallet needs to know it. */
export type NetworkSpec = {
  key: string;
  label: string;
  chainId: number;
  rpc: string;
  explorer: string;
  nativeCurrency: string;
};

declare global {
  interface Window {
    ethereum?: Ethereum;
  }
}

export type WalletChoice = { id: string; name: string };

/** Every injected wallet the page can see: MetaMask and OKX usually inject together when both are installed. */
function providers(): Ethereum[] {
  if (typeof window === "undefined") return [];
  const eth = window.ethereum;
  if (!eth) return [];
  if (Array.isArray(eth.providers) && eth.providers.length) return eth.providers;
  return [eth];
}

function nameOf(wallet: Ethereum, index: number): string {
  if (wallet.isMetaMask) return "MetaMask";
  if (wallet.isOkxWallet) return "OKX Wallet";
  return `Wallet ${index + 1}`;
}

export function listWallets(): WalletChoice[] {
  return providers().map((wallet, index) => ({ id: String(index), name: nameOf(wallet, index) }));
}

export function walletAvailable(): boolean {
  return providers().length > 0;
}

/** MetaMask first, then OKX, then whatever is there — the usual order people expect. */
export function preferredWallet(): WalletChoice | null {
  const list = listWallets();
  if (!list.length) return null;
  const byName = (wanted: string) => list.find((entry) => entry.name === wanted);
  return byName("MetaMask") ?? byName("OKX Wallet") ?? list[0];
}

function providerFor(id?: string): Ethereum | null {
  const list = providers();
  if (!list.length) return null;
  const wanted = id ? Number(id) : NaN;
  if (Number.isInteger(wanted) && list[wanted]) return list[wanted];
  const preferred = preferredWallet();
  return preferred ? list[Number(preferred.id)] : list[0];
}

export function walletName(id?: string): string {
  const wallet = providerFor(id);
  if (!wallet) return "";
  const index = providers().indexOf(wallet);
  return nameOf(wallet, index < 0 ? 0 : index);
}

export async function knownAccount(id?: string): Promise<string> {
  const wallet = providerFor(id);
  if (!wallet) return "";
  try {
    const accounts = (await wallet.request({ method: "eth_accounts" })) as string[];
    return accounts?.[0] && ADDRESS.test(accounts[0]) ? accounts[0] : "";
  } catch {
    return "";
  }
}

export async function connectAccount(id?: string): Promise<string> {
  const wallet = providerFor(id);
  if (!wallet) throw new Error("No wallet was found. Install MetaMask or OKX Wallet to send a transaction.");
  const accounts = (await wallet.request({ method: "eth_requestAccounts" })) as string[];
  const first = accounts?.[0] ?? "";
  if (!ADDRESS.test(first)) throw new Error("The wallet did not return an account.");
  return first;
}

/**
 * Puts the wallet on the network of this deployment — studionet, chain 61999 — and adds it when the wallet has never
 * heard of it. This is done with the wallet's own chain calls and nothing else: no snap, no plugin, no third-party
 * page. The wallet is asked to switch first, so a wallet that already has the network is not prompted at all.
 */
export async function switchToNetwork(spec: NetworkSpec, id?: string): Promise<void> {
  const wallet = providerFor(id);
  if (!wallet || !spec.chainId) return;
  const chainId = `0x${spec.chainId.toString(16)}`;
  const current = String((await wallet.request({ method: "eth_chainId" }).catch(() => "")) ?? "").toLowerCase();
  if (current === chainId) return;

  const params = {
    chainId,
    chainName: spec.label,
    rpcUrls: [spec.rpc],
    nativeCurrency: { name: spec.nativeCurrency, symbol: spec.nativeCurrency, decimals: 18 },
    blockExplorerUrls: spec.explorer ? [spec.explorer] : [],
  };

  try {
    await wallet.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
    return;
  } catch (err) {
    const code = Number((err as { code?: number })?.code ?? 0);
    // 4902: the wallet does not know this chain yet — add it, then switch.
    if (code !== 4902 && code !== -32603) throw err;
  }

  await wallet.request({ method: "wallet_addEthereumChain", params: [params] });
  await wallet.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
}

export async function readBalance(address: string, id?: string): Promise<bigint> {
  const wallet = providerFor(id);
  if (!wallet || !ADDRESS.test(address)) return BigInt(0);
  try {
    const value = (await wallet.request({ method: "eth_getBalance", params: [address, "latest"] })) as string;
    return BigInt(value ?? "0x0");
  } catch {
    return BigInt(0);
  }
}

export type WalletSendResult = {
  hash: string;
  exec: string;
  returned: unknown;
  refused?: string;
};

export type WalletSendParams = {
  network: NetworkSpec;
  contract: string;
  account: string;
  providerId?: string;
  action: ActionName;
  args: unknown[];
  value?: bigint;
};

/**
 * One write, signed by the wallet. The fee distribution is estimated first and attached to every transaction, so a
 * call never reaches the network without the GEN to pay for it.
 */
export async function sendViaWallet(params: WalletSendParams): Promise<WalletSendResult> {
  const wallet = providerFor(params.providerId);
  if (!wallet) throw new Error("No wallet was found. Install MetaMask or OKX Wallet to send a transaction.");
  if (!ADDRESS.test(params.account)) throw new Error("Connect the wallet first.");
  if (!ADDRESS.test(params.contract)) throw new Error("No contract address is configured.");

  // On the right chain before anything is estimated or signed.
  await switchToNetwork(params.network, params.providerId);

  const client = createClient({
    chain: (CHAINS[params.network.key] ?? studionet) as never,
    account: params.account as `0x${string}`,
    provider: wallet as never,
  });

  const allocation = phaseSeconds(params.action);
  const estimate = await client.estimateTransactionFees({
    leaderTimeunitsAllocation: allocation,
    validatorTimeunitsAllocation: allocation,
  });

  const hash = await client.writeContract({
    address: params.contract as `0x${string}`,
    functionName: params.action,
    args: toWeiAction(params.action, params.args) as never,
    value: params.value ?? BigInt(0),
    fees: { distribution: estimate.distribution, feeValue: estimate.feeValue },
  });

  const receipt = (await client.waitForTransactionReceipt({
    hash,
    status: TransactionStatus.ACCEPTED,
    retries: 600,
    interval: 5000,
  })) as {
    consensus_data?: { leader_receipt?: Record<string, unknown> | Record<string, unknown>[] };
    statusName?: string;
    status_name?: string;
  };

  const leader = receipt?.consensus_data?.leader_receipt;
  const first = Array.isArray(leader) ? leader[0] : leader;
  const exec = String((first as Record<string, unknown> | undefined)?.execution_result ?? "?");
  const result = (first as Record<string, unknown> | undefined)?.result as Record<string, unknown> | undefined;
  let returned: unknown = result?.payload;
  if (returned && typeof returned === "object" && "readable" in (returned as Record<string, unknown>)) {
    returned = (returned as Record<string, unknown>).readable;
  }
  if (typeof returned === "string") {
    try {
      returned = JSON.parse(returned);
    } catch {
      /* the contract answered in plain words */
    }
  }
  if (exec === "ERROR") {
    return {
      hash,
      exec,
      returned: null,
      refused: typeof returned === "string" ? returned : "The contract refused this call.",
    };
  }
  return { hash, exec, returned: returned ?? null };
}

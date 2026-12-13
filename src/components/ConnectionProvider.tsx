"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  type WalletChoice,
  connectAccount,
  knownAccount,
  listWallets,
  preferredWallet,
  readBalance,
  switchToNetwork,
  walletAvailable,
  walletName,
} from "@/lib/wallet";

export type ConfigPayload = {
  configured: boolean;
  source: "override" | "environment" | "deployment" | "none";
  sourceText: string;
  address: string;
  deployedAt: string;
  network: { key: string; label: string; chainId: number; rpc: string; explorer: string; nativeCurrency: string };
  launcher: { configured: boolean; chainId: number; factory: string };
  networks: { key: string; label: string }[];
  fetchedAt: string;
};

export type WalletPayload = {
  /** False until the browser has been asked which wallets exist, so the first paint claims nothing. */
  detected: boolean;
  available: boolean;
  choices: WalletChoice[];
  providerId: string;
  providerName: string;
  address: string;
  balance: string; // wei, as a decimal string
  status: string;
};

type ConnectionState = {
  ready: boolean;
  config: ConfigPayload | null;
  override: string;
  networkKey: string;
  selectedToken: string;
  error: string;
  wallet: WalletPayload;
  setOverride: (address: string) => void;
  clearOverride: () => void;
  setNetworkKey: (key: string) => void;
  setSelectedToken: (token: string) => void;
  connectWallet: (providerId?: string) => Promise<string>;
  disconnectWallet: () => void;
  topUp: () => Promise<string>;
  reload: () => void;
  /** Query string that pins this request to the address and network currently in use. */
  query: string;
};

const STORAGE_ADDRESS = "prooflink.address";
const STORAGE_NETWORK = "prooflink.network";
const STORAGE_WALLET = "prooflink.wallet";

const Context = createContext<ConnectionState | null>(null);

export function useConnection(): ConnectionState {
  const value = useContext(Context);
  if (!value) throw new Error("useConnection must be used inside ConnectionProvider");
  return value;
}

function readStorage(key: string): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeStorage(key: string, value: string) {
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    /* storage may be disabled; the setting simply does not persist */
  }
}

export default function ConnectionProvider({ children }: { children: ReactNode }) {
  const [override, setOverrideState] = useState("");
  const [networkKey, setNetworkKeyState] = useState("");
  const [config, setConfig] = useState<ConfigPayload | null>(null);
  const [error, setError] = useState("");
  const [selectedToken, setSelectedTokenState] = useState("");
  const [nonce, setNonce] = useState(0);
  const [wallet, setWallet] = useState<WalletPayload>({
    detected: false,
    available: false,
    choices: [],
    providerId: "",
    providerName: "",
    address: "",
    balance: "0",
    status: "",
  });

  const refresh = useCallback(async (address: string, providerId: string) => {
    const balance = await readBalance(address, providerId);
    setWallet((w) => (w.address === address ? { ...w, balance: balance.toString() } : w));
  }, []);

  useEffect(() => {
    setOverrideState(readStorage(STORAGE_ADDRESS));
    setNetworkKeyState(readStorage(STORAGE_NETWORK));
    const savedWallet = readStorage(STORAGE_WALLET);
    const choices = listWallets();
    const preferred = preferredWallet();
    const providerId = choices.some((c) => c.id === savedWallet) ? savedWallet : (preferred?.id ?? "");
    setWallet((w) => ({
      ...w,
      detected: true,
      available: choices.length > 0,
      choices,
      providerId,
      providerName: providerId ? walletName(providerId) : "",
    }));
    setNonce((n) => n + 1);

    if (choices.length) {
      void knownAccount(providerId).then((address) => {
        if (address) {
          setWallet((w) => ({ ...w, address, providerId, providerName: walletName(providerId) }));
          void refresh(address, providerId);
        }
      });

      const eth = window.ethereum;
      const onAccounts = (accounts: string[]) => {
        const next = accounts?.[0] ?? "";
        setWallet((w) => ({
          ...w,
          address: next,
          balance: "0",
          status: next ? "The wallet changed." : "The wallet disconnected.",
        }));
        if (next) void refresh(next, providerId);
      };
      eth?.on?.("accountsChanged", onAccounts);
      return () => eth?.removeListener?.("accountsChanged", onAccounts);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (override) params.set("contract", override);
    if (networkKey) params.set("network", networkKey);
    let cancelled = false;
    fetch(`/api/config?${params.toString()}`)
      .then(async (res) => {
        const body = await res.json();
        if (cancelled) return;
        setConfig(body as ConfigPayload);
        setError(body?.error ? String(body.error) : "");
      })
      .catch(() => {
        if (!cancelled) setError("The connection settings could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [override, networkKey, nonce]);

  const setOverride = useCallback((address: string) => {
    setOverrideState(address.trim());
    writeStorage(STORAGE_ADDRESS, address.trim());
  }, []);

  const clearOverride = useCallback(() => {
    setOverrideState("");
    writeStorage(STORAGE_ADDRESS, "");
  }, []);

  const setNetworkKey = useCallback((key: string) => {
    setNetworkKeyState(key);
    writeStorage(STORAGE_NETWORK, key);
  }, []);

  /** Tops the wallet up first, so a transaction always has GEN for its fee distribution. */
  const topUp = useCallback(async () => {
    if (!wallet.address) return "Connect a wallet first.";
    setWallet((w) => ({ ...w, status: "Checking the balance for fees…" }));
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: wallet.address, network: networkKey || config?.network.key || "" }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(String(body.error ?? "The balance could not be checked."));
      const note = String(body.note ?? "");
      setWallet((w) => ({ ...w, balance: String(body.balance ?? w.balance), status: note }));
      return note;
    } catch (err) {
      const message = String((err as Error)?.message || err);
      setWallet((w) => ({ ...w, status: message }));
      return message;
    }
  }, [wallet.address, networkKey, config?.network.key]);

  const connectWallet = useCallback(
    async (providerId?: string) => {
      const id = providerId ?? wallet.providerId ?? preferredWallet()?.id ?? "";
      setWallet((w) => ({ ...w, status: "Connecting to the wallet…" }));
      try {
        const address = await connectAccount(id);
        // Put the wallet on this deployment's network (studionet, chain 61999) before anything else happens.
        if (config?.network?.chainId) await switchToNetwork(config.network, id).catch(() => undefined);
        writeStorage(STORAGE_WALLET, id);
        setWallet((w) => ({
          ...w,
          detected: true,
          available: true,
          address,
          providerId: id,
          providerName: walletName(id),
        }));
        await refresh(address, id);
        const note = await fetch("/api/faucet", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ address, network: config?.network.key ?? networkKey }),
        })
          .then((r) => r.json())
          .catch(() => null);
        setWallet((w) =>
          note?.balance
            ? { ...w, balance: String(note.balance), status: String(note.note ?? "The wallet is ready.") }
            : { ...w, status: "The wallet is connected." },
        );
        return address;
      } catch (err) {
        const message = String((err as Error)?.message || err);
        setWallet((w) => ({ ...w, status: message }));
        throw err;
      }
    },
    [wallet.providerId, networkKey, config?.network.key, refresh],
  );

  const disconnectWallet = useCallback(() => {
    setWallet((w) => ({
      ...w,
      address: "",
      balance: "0",
      status: "The wallet is disconnected. Connect it again to send a transaction.",
    }));
  }, []);

  const value = useMemo<ConnectionState>(() => {
    const params = new URLSearchParams();
    if (override) params.set("contract", override);
    if (networkKey) params.set("network", networkKey);
    return {
      ready: config !== null,
      config,
      override,
      networkKey,
      selectedToken,
      error,
      wallet,
      setOverride,
      clearOverride,
      setNetworkKey,
      setSelectedToken: setSelectedTokenState,
      connectWallet,
      disconnectWallet,
      topUp,
      reload,
      query: params.toString(),
    };
  }, [
    config,
    override,
    networkKey,
    selectedToken,
    error,
    wallet,
    setOverride,
    clearOverride,
    setNetworkKey,
    connectWallet,
    disconnectWallet,
    topUp,
    reload,
  ]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

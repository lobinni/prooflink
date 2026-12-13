"use client";

import { useState } from "react";
import { useConnection } from "./ConnectionProvider";
import { fromWei, shortAddress } from "@/lib/format";

/**
 * The only signer this interface has: an injected wallet — MetaMask or OKX — is asked for an account, moved to the
 * network of the deployment and topped up so every transaction carries the GEN its fees need.
 */
export default function WalletPanel() {
  const { wallet, config, connectWallet, disconnectWallet, topUp } = useConnection();
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  const connect = async (providerId?: string) => {
    setBusy(providerId ?? "connect");
    setNote("");
    try {
      const address = await connectWallet(providerId);
      setNote(`${wallet.providerName || "The wallet"} is connected as ${shortAddress(address, 4)}.`);
    } catch (err) {
      setNote(String((err as Error)?.message || err));
    } finally {
      setBusy("");
    }
  };

  const fund = async () => {
    setBusy("top-up");
    setNote(await topUp());
    setBusy("");
  };

  const connected = Boolean(wallet.address);
  const many = wallet.choices.length > 1;

  return (
    <section aria-label="Wallet" className="border-t border-rule pt-5">
      <div className="label-rule">Wallet</div>

      {!wallet.detected && <p className="mt-3 font-sans text-[12.5px] text-graphite">Looking for a wallet…</p>}

      {wallet.detected && !wallet.available && (
        <p className="mt-3 font-sans text-[12.5px] leading-relaxed text-graphite">
          No wallet was found in this browser. Install MetaMask or OKX Wallet to send a transaction; reading the
          ledger needs no wallet.
        </p>
      )}

      {wallet.detected && wallet.available && !connected && (
        <>
          <p className="mt-3 font-sans text-[12.5px] leading-relaxed text-graphite">
            {many
              ? "Two wallets are installed. Choose the one that signs."
              : "Connect the wallet to sign live calls yourself: it switches to this network and pays the fees."}
          </p>
          <div className="mt-3 flex flex-col gap-2">
            {wallet.choices.map((choice) => (
              <button
                key={choice.id}
                type="button"
                className="btn w-full"
                onClick={() => void connect(choice.id)}
                disabled={Boolean(busy)}
              >
                {busy === choice.id ? "Connecting…" : `Connect ${choice.name}`}
              </button>
            ))}
          </div>
        </>
      )}

      {connected && (
        <>
          <dl className="mt-3 space-y-1.5 font-mono text-[11px] text-graphite">
            <div className="flex justify-between gap-3">
              <dt className="text-faint">Wallet</dt>
              <dd>{wallet.providerName}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-faint">Account</dt>
              <dd title={wallet.address}>{shortAddress(wallet.address, 4)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-faint">Balance</dt>
              <dd>
                {fromWei(wallet.balance)} {config?.network.nativeCurrency ?? "GEN"}
              </dd>
            </div>
          </dl>

          <button type="button" className="btn mt-3 w-full" onClick={fund} disabled={Boolean(busy)}>
            {busy === "top-up" ? "Checking…" : "Top up fees"}
          </button>

          <button
            type="button"
            className="mt-3 block font-mono text-[11px] text-graphite underline decoration-rule underline-offset-4 hover:text-ink"
            onClick={disconnectWallet}
          >
            Disconnect
          </button>
        </>
      )}

      {(note || wallet.status) && (
        <p className="mt-3 font-sans text-[12px] leading-relaxed text-graphite">{note || wallet.status}</p>
      )}
    </section>
  );
}

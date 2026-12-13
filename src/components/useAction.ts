"use client";

import { useCallback, useState } from "react";
import { useConnection } from "./ConnectionProvider";
import { verdictOf } from "./Stamp";
import { toWei } from "@/lib/format";
import { type ActionName, validateArgs } from "@/lib/actions";
import { sendViaWallet } from "@/lib/wallet";

export type ActionOutcome = {
  kind: "sent" | "refused" | "failed";
  headline: string;
  detail: string;
  hash?: string;
};

type Options = { amount?: string };

/**
 * Sends one write and turns whatever comes back into sentences. Everything is signed by the connected wallet —
 * MetaMask or OKX — and the transaction always carries a fee distribution, with the wallet topped up first, so a
 * call never fails for want of GEN.
 */
export function useAction() {
  const { reload, config, wallet, topUp } = useConnection();
  const [busy, setBusy] = useState("");
  const [outcome, setOutcome] = useState<ActionOutcome | null>(null);

  const describe = useCallback((returned: unknown, hash: string, refused?: string): ActionOutcome => {
    if (refused) return { kind: "refused", headline: "The contract refused this call", detail: refused, hash };
    const record = (typeof returned === "object" && returned !== null ? returned : {}) as Record<string, unknown>;
    const status = typeof record.status === "string" ? record.status : "";
    const headline =
      typeof returned === "string" && returned
        ? returned
        : status
          ? verdictOf(status)
          : typeof record.change === "string" && record.change
            ? record.change
            : "Recorded";
    return {
      kind: "sent",
      headline,
      detail: [record.reason, record.change].filter(Boolean).join(" — "),
      hash,
    };
  }, []);

  const run = useCallback(
    async (fn: string, args: unknown[], options: Options = {}) => {
      const action = fn as ActionName;
      setBusy(fn);
      setOutcome(null);
      try {
        const problem = validateArgs(action, args);
        if (problem) {
          setOutcome({ kind: "failed", headline: "That call is not valid", detail: problem });
          return;
        }

        if (!wallet.address) {
          setOutcome({
            kind: "failed",
            headline: "Connect a wallet first",
            detail: "Transactions are signed by MetaMask or OKX Wallet. Connect one in the margin rail, then run this again.",
          });
          return;
        }
        if (!config?.address) {
          setOutcome({
            kind: "failed",
            headline: "No contract address",
            detail: "Deploy the contract, or enter an address in the connection panel.",
          });
          return;
        }

        await topUp();
        const sent = await sendViaWallet({
          network: config.network,
          contract: config.address,
          account: wallet.address,
          providerId: wallet.providerId,
          action,
          args,
          value: action === "deposit" ? toWei(String(options.amount ?? "0")) : BigInt(0),
        });
        setOutcome(describe(sent.returned, sent.hash, sent.refused));
        reload();
      } catch (err) {
        setOutcome({
          kind: "failed",
          headline: "The call could not be sent",
          detail: String((err as Error)?.message || "The network did not answer."),
        });
      } finally {
        setBusy("");
      }
    },
    [wallet.address, wallet.providerId, config, reload, topUp, describe],
  );

  const explorer = config?.network.explorer ?? "";
  return { busy, outcome, run, explorer };
}

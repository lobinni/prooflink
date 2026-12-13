"use client";

import { useEffect, useState } from "react";
import { useConnection } from "./ConnectionProvider";
import { useAction } from "./useAction";
import LoadSample from "./LoadSample";
import Stamp from "./Stamp";
import { fromWei, shortAddress, stamp, until } from "@/lib/format";
import { preflight, type Link, type Totals } from "@/lib/registry";

const OPERATIONS: { fn: "bond" | "challenge" | "settle" | "unbond" | "release"; label: string; note: string }[] = [
  { fn: "bond", label: "Bond", note: "The launch wallet backs the claim with credit." },
  { fn: "challenge", label: "Challenge", note: "Anyone but the team stakes a fifth of the bond." },
  { fn: "settle", label: "Settle", note: "The second reading, two hours after the challenge." },
  { fn: "unbond", label: "Unbond", note: "Starts the two-day wait before the bond can leave." },
  { fn: "release", label: "Release", note: "Returns a waited, unchallenged bond to the team." },
];

export default function Account() {
  const { ready, config, query, selectedToken, reload, wallet } = useConnection();
  const { busy, outcome, run, explorer } = useAction();

  const [totals, setTotals] = useState<Totals | null>(null);
  const [credit, setCredit] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const [link, setLink] = useState<Link | null>(null);
  const [amount, setAmount] = useState("0.2");

  useEffect(() => {
    const stored = typeof window !== "undefined" ? (window.localStorage.getItem("prooflink.token") ?? "") : "";
    setToken(selectedToken || stored);
    const onSelect = (event: Event) => setToken(String((event as CustomEvent<string>).detail ?? ""));
    window.addEventListener("prooflink:select", onSelect);
    return () => window.removeEventListener("prooflink:select", onSelect);
  }, [selectedToken]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const params = new URLSearchParams(query);
    params.set("view", "summary");
    if (wallet.address) params.set("account", wallet.address);
    fetch(`/api/registry?${params.toString()}`)
      .then(async (res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!cancelled && body) {
          setTotals(body as Totals);
          setCredit(typeof body.credit === "string" ? body.credit : null);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [ready, query, wallet.address]);

  useEffect(() => {
    if (!ready || !/^0x[0-9a-fA-F]{40}$/.test(token)) {
      setLink(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/registry?view=links&token=${token}&${query}`)
      .then(async (res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!cancelled) setLink((body?.link as Link) ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [ready, token, query]);

  const tokenValid = /^0x[0-9a-fA-F]{40}$/.test(token);
  const signer = wallet.address; // the credit belongs to the connected wallet
  const blocked = tokenValid ? "" : "Enter a token address to act on a claim.";

  return (
    <section id="account" className="scroll-mt-6 border-t border-rule px-6 pb-16 pt-10 lg:px-12">
      <div className="label-rule">04 — Account</div>

      <div className="mt-5 grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)]">
        <div>
          <h2 className="max-w-lg font-display text-[clamp(1.9rem,3.4vw,2.9rem)] font-semibold leading-[1.06] tracking-tight">
            Credit in, bonds held, GEN out.
          </h2>
          <p className="mt-4 max-w-lg font-sans text-[15px] leading-relaxed text-graphite">
            Bonds and stakes are paid from deposited credit, so a reading never carries GEN. The only way value
            leaves the contract is a withdrawal back to the caller.
          </p>

          <dl className="mt-8 border-t border-ink">
            {[
              ["Held for bonds and open stakes", fromWei(totals?.held ?? "0")],
              ["Credit owed to depositors", fromWei(totals?.owed ?? "0")],
              ["Withdrawn so far", fromWei(totals?.withdrawn ?? "0")],
              ["Readings recorded", String(totals?.links ?? 0)],
            ].map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-4 border-b border-rule-soft py-3">
                <dt className="font-sans text-[14px] text-graphite">{label}</dt>
                <dd className="font-mono text-[15px]">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-7 border border-rule bg-paper-deep px-6 py-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="label-rule flex-1">Operator credit</div>
              <LoadSample
                filled={[...(amount.trim() ? (["amount"] as const) : []), ...(token.trim() ? (["token"] as const) : [])]}
                onApply={(fields) => {
                  if (fields.amount) setAmount(String(fields.amount));
                  if (fields.token) setToken(String(fields.token));
                }}
              />
            </div>
            <p className="mt-3 font-display text-[32px] font-semibold leading-none">
              {credit === null ? "—" : fromWei(credit)} <span className="text-base font-normal text-graphite">GEN</span>
            </p>
            <p className="mt-2 font-mono text-[11px] text-faint">
              {signer
                ? `held by ${shortAddress(signer, 6)} · ${wallet.providerName || "wallet"}`
                : "connect a wallet to see its credit"}
            </p>

            <div className="mt-4 flex flex-wrap items-end gap-3">
              <label className="block w-32">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">Deposit GEN</span>
                <input
                  className="field mt-1"
                  value={amount}
                  inputMode="decimal"
                  onChange={(e) => setAmount(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="btn"
                disabled={busy === "deposit" || !config?.configured}
                onClick={() => void run("deposit", [], { amount })}
              >
                {busy === "deposit" ? "Sending…" : "Deposit"}
              </button>
              <button
                type="button"
                className="btn btn-quiet"
                disabled={busy === "withdraw"}
                onClick={() => void run("withdraw", [])}
              >
                {busy === "withdraw" ? "Sending…" : "Withdraw"}
              </button>
            </div>
          </div>
        </div>

        <div className="border-t border-ink pt-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h3 className="font-display text-2xl font-semibold">Operations on one claim</h3>
            {link && <Stamp status={link.status} />}
          </div>

          <label className="mt-5 block">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">Token address</span>
            <input
              className="field mt-1"
              value={token}
              spellCheck={false}
              placeholder="0x…"
              onChange={(e) => setToken(e.target.value)}
            />
          </label>

          {link && (
            <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 font-mono text-[11.5px] text-graphite sm:grid-cols-3">
              <div>
                <span className="block text-faint">bond</span>
                {fromWei(link.bond)} GEN
              </div>
              <div>
                <span className="block text-faint">stake</span>
                {fromWei(link.stake_for)} GEN
              </div>
              <div>
                <span className="block text-faint">checked</span>
                {stamp(link.checked_at)}
              </div>
              <div>
                <span className="block text-faint">challenge</span>
                {link.status === "CHALLENGED" ? until(link.challenge_until) : "none open"}
              </div>
              <div>
                <span className="block text-faint">exit</span>
                {link.unbond_after ? until(link.unbond_after) : "not requested"}
              </div>
              <div>
                <span className="block text-faint">settled</span>
                {link.settle_tries} of 5 tries
              </div>
            </div>
          )}

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {OPERATIONS.map((op) => {
              const reason = blocked || preflight(op.fn, link, signer);
              return (
                <div key={op.fn} className="border border-rule bg-paper-deep px-4 py-4">
                  <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">{op.label}</div>
                  <p className="mt-1.5 font-sans text-[13px] leading-snug text-graphite">{op.note}</p>
                  <button
                    type="button"
                    className="btn mt-3 w-full"
                    disabled={Boolean(reason) || busy === op.fn || !config?.configured}
                    onClick={() =>
                      void run(
                        op.fn,
                        op.fn === "bond" ? [token.trim(), amount] : [token.trim()],
                        op.fn === "bond" ? { amount: undefined } : {},
                      )
                    }
                  >
                    {busy === op.fn ? "Sending…" : op.label}
                  </button>
                  {reason && <p className="mt-2 font-sans text-[12px] leading-snug text-faint">{reason}</p>}
                </div>
              );
            })}
          </div>

          {outcome && (
            <div
              className="mt-6 border-l-2 pl-4"
              style={{ borderColor: outcome.kind === "sent" ? "var(--color-seal-green)" : "var(--color-seal-red)" }}
            >
              <p
                className="font-display text-xl font-semibold"
                style={{ color: outcome.kind === "sent" ? "var(--color-seal-green)" : "var(--color-seal-red)" }}
              >
                {outcome.headline}
              </p>
              {outcome.detail && (
                <p className="mt-1.5 font-sans text-[14.5px] leading-relaxed text-graphite">{outcome.detail}</p>
              )}
              {outcome.hash && explorer && (
                <a
                  className="mt-2 inline-block font-mono text-[11px] text-ink underline decoration-rule underline-offset-4 hover:decoration-seal-green"
                  href={`${explorer}/transaction/${outcome.hash}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Follow the transaction
                </a>
              )}
              <button type="button" className="mt-3 block font-mono text-[11px] text-faint underline" onClick={() => reload()}>
                Refresh the ledger
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

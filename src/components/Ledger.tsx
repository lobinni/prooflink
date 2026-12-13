"use client";

import { useCallback, useEffect, useState } from "react";
import { useConnection } from "./ConnectionProvider";
import Stamp, { verdictOf } from "./Stamp";
import { fromWei, shortAddress, stamp, until } from "@/lib/format";
import type { Link, Totals } from "@/lib/registry";

type Phase = "loading" | "ready" | "unconfigured" | "error";

const EMPTY: { phase: Phase; links: Link[]; totals: Totals | null; total: number; message: string } = {
  phase: "loading",
  links: [],
  totals: null,
  total: 0,
  message: "",
};

function hostOf(value: string): string {
  if (!value) return "no website recorded";
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return value;
  }
}

export default function Ledger() {
  const { ready, config, query } = useConnection();
  const [state, setState] = useState(EMPTY);
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    if (!ready) return;
    setState((s) => ({ ...s, phase: "loading" }));
    try {
      const res = await fetch(`/api/registry?view=links&start=0&limit=25&${query}`);
      const body = await res.json();
      if (res.status === 503) {
        setState({ ...EMPTY, phase: "unconfigured", message: String(body.error ?? "") });
        return;
      }
      if (!res.ok) {
        setState({ ...EMPTY, phase: "error", message: String(body.error ?? "The ledger could not be read.") });
        return;
      }
      setState({
        phase: "ready",
        links: Array.isArray(body.links) ? (body.links as Link[]) : [],
        totals: (body.totals as Totals) ?? null,
        total: Number(body.total ?? 0),
        message: "",
      });
    } catch {
      setState({ ...EMPTY, phase: "error", message: "The ledger could not be read." });
    }
  }, [ready, query]);

  useEffect(() => {
    void load();
  }, [load, tick]);

  const { phase, links, totals, total, message } = state;

  return (
    <section id="ledger" className="scroll-mt-6 border-t border-rule px-6 pb-16 pt-10 lg:px-12">
      <div className="label-rule">01 — The ledger</div>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-2xl">
          <h2 className="font-display text-[clamp(2rem,4vw,3.25rem)] font-semibold leading-[1.05] tracking-tight">
            Every claim on record, with its verdict stamped.
          </h2>
          <p className="mt-4 max-w-xl font-sans text-[15px] leading-relaxed text-graphite">
            One row per token the contract has read. The verdict is the last agreed reading; the bond behind it and
            the stake against it are the amounts currently held.
          </p>
        </div>
        <div className="flex items-center gap-5 font-mono text-[11px] text-graphite">
          <span>
            <span className="text-faint">held</span> {fromWei(totals?.held ?? "0")} GEN
          </span>
          <span>
            <span className="text-faint">credit</span> {fromWei(totals?.owed ?? "0")} GEN
          </span>
          <button type="button" className="btn btn-quiet" onClick={() => setTick((t) => t + 1)}>
            Refresh
          </button>
        </div>
      </div>

      <div className="mt-8 overflow-x-auto">
        {phase === "loading" && (
          <div className="space-y-3 py-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-8 w-full bg-rule-soft" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </div>
        )}

        {phase === "unconfigured" && (
          <div className="border border-rule bg-paper-deep px-7 py-9">
            <h3 className="font-display text-2xl font-semibold">No contract address is configured</h3>
            <p className="mt-3 max-w-2xl font-sans text-[15px] leading-relaxed text-graphite">
              {message || "Deploy the contract, or enter an address in the connection panel."}
            </p>
            <ol className="mt-5 max-w-2xl space-y-2 font-sans text-[14.5px] text-graphite">
              <li className="flex gap-3">
                <span className="font-mono text-[11px] text-faint">1</span>
                <span>Deploy the contract with the deployment script; it records the address for you.</span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-[11px] text-faint">2</span>
                <span>Or paste an existing address into the connection panel on the left and apply it.</span>
              </li>
            </ol>
          </div>
        )}

        {phase === "error" && (
          <div className="border border-seal-red/40 bg-paper-deep px-7 py-9">
            <h3 className="font-display text-2xl font-semibold text-seal-red">The ledger could not be read</h3>
            <p className="mt-3 max-w-2xl font-sans text-[15px] leading-relaxed text-graphite">{message}</p>
            <button type="button" className="btn mt-5" onClick={() => setTick((t) => t + 1)}>
              Try again
            </button>
          </div>
        )}

        {phase === "ready" && links.length === 0 && (
          <div className="border border-rule bg-paper-deep px-7 py-9">
            <h3 className="font-display text-2xl font-semibold">Nothing has been read yet</h3>
            <p className="mt-3 max-w-2xl font-sans text-[15px] leading-relaxed text-graphite">
              This contract has recorded no readings. Open one against a real launch below, and the first row appears
              here.
            </p>
          </div>
        )}

        {phase === "ready" && links.length > 0 && (
          <table className="w-full min-w-[860px] border-collapse text-left">
            <thead>
              <tr className="border-y border-ink font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
                <th className="w-10 py-3 pr-3 font-normal">№</th>
                <th className="py-3 pr-4 font-normal">Token</th>
                <th className="py-3 pr-4 font-normal">Claimed site</th>
                <th className="py-3 pr-4 font-normal">Verdict</th>
                <th className="py-3 pr-4 text-right font-normal">Bond</th>
                <th className="py-3 pr-4 text-right font-normal">Stake</th>
                <th className="py-3 pr-4 font-normal">Last reading</th>
                <th className="py-3 font-normal" />
              </tr>
            </thead>
            <tbody>
              {links.map((link, i) => (
                <tr
                  key={link.token}
                  className="row-in border-b border-rule-soft align-top transition-colors hover:bg-paper-deep"
                  style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}
                >
                  <td className="py-4 pr-3 font-mono text-[11px] text-faint">{String(link.index + 1).padStart(2, "0")}</td>
                  <td className="py-4 pr-4">
                    <a
                      className="font-mono text-[13px] text-ink underline decoration-rule underline-offset-4 hover:decoration-seal-green"
                      href={`${config?.network.explorer ?? ""}/address/${link.token}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {shortAddress(link.token, 6)}
                    </a>
                    <div className="mt-1 font-mono text-[10.5px] text-faint">
                      launched by {shortAddress(link.creator, 4)}
                    </div>
                  </td>
                  <td className="py-4 pr-4">
                    <div className="font-sans text-[14px] font-medium">{hostOf(link.website)}</div>
                    <div className="mt-1 max-w-[240px] truncate font-mono text-[10.5px] text-faint">{link.page_url}</div>
                  </td>
                  <td className="py-4 pr-4">
                    <Stamp status={link.status} />
                    <div className="mt-2 max-w-[220px] font-sans text-[12.5px] leading-snug text-graphite">
                      {link.reason || "—"}
                    </div>
                  </td>
                  <td className="py-4 pr-4 text-right font-mono text-[13px]">{fromWei(link.bond)}</td>
                  <td className="py-4 pr-4 text-right font-mono text-[13px] text-graphite">{fromWei(link.stake_for)}</td>
                  <td className="py-4 pr-4">
                    <div className="font-mono text-[11.5px] text-graphite">{stamp(link.checked_at)}</div>
                    <div className="mt-1 font-mono text-[10.5px] text-faint">
                      {verdictOf(link.status) === "CHALLENGED"
                        ? `second reading ${until(link.challenge_until)}`
                        : link.unbond_after
                          ? `exit ${until(link.unbond_after)}`
                          : `block ${link.block}`}
                    </div>
                  </td>
                  <td className="py-4 text-right">
                    <button
                      type="button"
                      className="btn btn-quiet"
                      onClick={() => {
                        window.localStorage.setItem("prooflink.token", link.token);
                        document.getElementById("rulings")?.scrollIntoView({ behavior: "smooth", block: "start" });
                        window.dispatchEvent(new CustomEvent("prooflink:select", { detail: link.token }));
                      }}
                    >
                      Rulings
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-ink font-mono text-[11px] text-graphite">
                <td colSpan={4} className="py-3 pr-4 uppercase tracking-[0.16em] text-faint">
                  {total} reading{total === 1 ? "" : "s"} recorded
                </td>
                <td className="py-3 pr-4 text-right">{fromWei(totals?.held ?? "0")} held</td>
                <td className="py-3 pr-4 text-right">{fromWei(totals?.owed ?? "0")} credit</td>
                <td colSpan={2} className="py-3 text-right">
                  {fromWei(totals?.withdrawn ?? "0")} withdrawn
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </section>
  );
}

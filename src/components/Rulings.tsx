"use client";

import { useEffect, useState } from "react";
import { useConnection } from "./ConnectionProvider";
import { shortAddress, stamp } from "@/lib/format";
import type { Ruling } from "@/lib/registry";

const KIND_LABEL: Record<string, string> = {
  check: "Reading",
  challenge: "Challenge",
  settle: "Settlement",
};

export default function Rulings() {
  const { ready, config, query, selectedToken } = useConnection();
  const [token, setToken] = useState("");
  const [rulings, setRulings] = useState<Ruling[]>([]);
  const [total, setTotal] = useState(0);
  const [phase, setPhase] = useState<"idle" | "loading" | "ready" | "error" | "empty">("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const stored = typeof window !== "undefined" ? (window.localStorage.getItem("prooflink.token") ?? "") : "";
    setToken(selectedToken || stored);
    const onSelect = (event: Event) => setToken(String((event as CustomEvent<string>).detail ?? ""));
    window.addEventListener("prooflink:select", onSelect);
    return () => window.removeEventListener("prooflink:select", onSelect);
  }, [selectedToken]);

  useEffect(() => {
    if (!ready || !/^0x[0-9a-fA-F]{40}$/.test(token)) {
      setPhase("idle");
      return;
    }
    let cancelled = false;
    setPhase("loading");
    fetch(`/api/registry?view=rulings&token=${token}&start=0&limit=25&${query}`)
      .then(async (res) => {
        const body = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setPhase("error");
          setMessage(String(body.error ?? "The rulings could not be read."));
          return;
        }
        const list = Array.isArray(body.rulings) ? (body.rulings as Ruling[]) : [];
        setRulings(list);
        setTotal(Number(body.total ?? list.length));
        setPhase(list.length ? "ready" : "empty");
      })
      .catch(() => {
        if (!cancelled) {
          setPhase("error");
          setMessage("The rulings could not be read.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [ready, token, query]);

  return (
    <section id="rulings" className="scroll-mt-6 border-t border-rule px-6 pb-16 pt-10 lg:px-12">
      <div className="label-rule">03 — Rulings</div>

      <div className="mt-5 grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)]">
        <div>
          <h2 className="max-w-lg font-display text-[clamp(1.9rem,3.4vw,2.9rem)] font-semibold leading-[1.06] tracking-tight">
            The docket behind one token.
          </h2>
          <p className="mt-4 max-w-lg font-sans text-[15px] leading-relaxed text-graphite">
            Every reading, challenge and settlement the contract recorded, newest first: what the validators found,
            and what it moved.
          </p>

          <label className="mt-7 block">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">Token address</span>
            <input
              className="field mt-1"
              value={token}
              spellCheck={false}
              placeholder="0x…"
              onChange={(e) => setToken(e.target.value)}
            />
          </label>
          {phase === "idle" && (
            <p className="mt-4 font-sans text-[14px] text-graphite">
              Pick a token from the ledger, or paste its address to open its docket.
            </p>
          )}
        </div>

        <div className="border-t border-ink pt-5">
          {phase === "loading" && (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton h-10 w-full bg-rule-soft" style={{ animationDelay: `${i * 120}ms` }} />
              ))}
            </div>
          )}

          {phase === "error" && (
            <div className="border-l-2 border-seal-red pl-4">
              <p className="font-display text-xl font-semibold text-seal-red">The docket could not be read</p>
              <p className="mt-1.5 font-sans text-[14.5px] text-graphite">{message}</p>
            </div>
          )}

          {phase === "empty" && (
            <div className="border-l-2 border-rule pl-4">
              <p className="font-display text-xl font-semibold">No rulings recorded</p>
              <p className="mt-1.5 font-sans text-[14.5px] text-graphite">
                This token has been read, but no challenge has been opened against it yet.
              </p>
            </div>
          )}

          {phase === "ready" && (
            <>
              <ol className="space-y-0">
                {rulings.map((ruling, i) => (
                  <li
                    key={ruling.n}
                    className="row-in grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 border-b border-rule-soft py-5"
                    style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}
                  >
                    <span className="font-mono text-[11px] text-faint">
                      {String(ruling.n + 1).padStart(2, "0")}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
                          {KIND_LABEL[ruling.kind] ?? ruling.kind}
                        </span>
                        <span className="font-display text-[17px] font-semibold">{ruling.outcome}</span>
                        <span className="font-mono text-[11px] text-graphite">{stamp(ruling.at)}</span>
                        <span className="font-mono text-[11px] text-faint">by {shortAddress(ruling.by, 4)}</span>
                      </div>
                      <p className="mt-1.5 font-sans text-[14.5px] leading-relaxed text-ink">{ruling.reason}</p>
                      <p className="mt-1 font-sans text-[13.5px] leading-relaxed text-graphite">{ruling.change}</p>
                      {ruling.page_url && (
                        <p className="mt-1.5 truncate font-mono text-[10.5px] text-faint">{ruling.page_url}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mt-4 font-mono text-[11px] text-faint">
                {total} entr{total === 1 ? "y" : "ies"} on file
                {config?.deployedAt ? ` · contract deployed ${stamp(config.deployedAt)}` : ""}
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

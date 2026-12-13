"use client";

import { useEffect, useRef, useState } from "react";
import Mark from "./Mark";
import WalletPanel from "./WalletPanel";
import { useConnection } from "./ConnectionProvider";

const SECTIONS = [
  { id: "ledger", n: "01", label: "The ledger" },
  { id: "reading", n: "02", label: "Open a reading" },
  { id: "rulings", n: "03", label: "Rulings" },
  { id: "account", n: "04", label: "Account" },
  { id: "documents", n: "05", label: "Documents" },
];

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export default function Rail() {
  const { config, ready, override, setOverride, clearOverride, networkKey, setNetworkKey, reload, error } =
    useConnection();
  const [draft, setDraft] = useState("");
  const [active, setActive] = useState("ledger");
  const [note, setNote] = useState("");
  const draftRef = useRef("");

  useEffect(() => {
    if (!draftRef.current) setDraft(config?.address ?? "");
  }, [config?.address]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-30% 0px -55% 0px", threshold: [0.05, 0.25, 0.6] },
    );
    SECTIONS.forEach((section) => {
      const node = document.getElementById(section.id);
      if (node) observer.observe(node);
    });
    return () => observer.disconnect();
  }, [ready]);

  const apply = () => {
    const value = draft.trim();
    draftRef.current = value;
    if (!value) {
      clearOverride();
      setNote("Back to the address in the deployment record.");
      return;
    }
    if (!ADDRESS.test(value)) {
      setNote("That is not a contract address: it needs 0x followed by 40 hexadecimal digits.");
      return;
    }
    setOverride(value);
    setNote("Reading this address from now on.");
  };

  const clear = () => {
    setDraft(config?.address ?? "");
    draftRef.current = "";
    clearOverride();
    setNote("");
    reload();
  };

  return (
    <aside className="relative z-10 border-b border-rule bg-margin lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:w-[300px] lg:overflow-y-auto lg:border-r lg:border-b-0">
      <div className="flex h-full flex-col gap-7 px-7 py-7">
        <div className="flex items-start gap-3">
          <Mark size={38} className="mt-[2px] text-ink" />
          <div>
            <div className="font-display text-[26px] font-semibold leading-none tracking-tight">ProofLink</div>
            <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-faint">Verified link registry</div>
          </div>
        </div>

        <nav aria-label="Sections">
          <ul className="space-y-0">
            {SECTIONS.map((section) => {
              const on = active === section.id;
              return (
                <li key={section.id} className="border-t border-rule-soft last:border-b">
                  <a
                    href={`#${section.id}`}
                    className="group flex items-baseline gap-3 py-2.5 transition-colors hover:text-seal-green"
                    style={{ color: on ? "var(--color-seal-green)" : "var(--color-ink)" }}
                  >
                    <span className="font-mono text-[10px] tracking-widest text-faint">{section.n}</span>
                    <span className="font-sans text-[13px] font-medium tracking-wide">{section.label}</span>
                    <span
                      aria-hidden
                      className="ml-auto h-px w-6 origin-right bg-seal-green transition-transform duration-300"
                      style={{ transform: on ? "scaleX(1)" : "scaleX(0)" }}
                    />
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <section aria-label="Connection" className="border-t border-rule pt-5">
          <div className="label-rule">Connection</div>
          <p className="mt-3 font-sans text-[12.5px] leading-relaxed text-graphite">
            {ready ? (
              config?.configured ? (
                <>
                  Reading the address from <span className="text-ink">{config.sourceText}</span>.
                </>
              ) : (
                <>No contract address is configured yet.</>
              )
            ) : (
              <span className="skeleton inline-block h-3 w-32 bg-rule-soft align-middle" />
            )}
          </p>

          <label className="mt-4 block font-mono text-[10px] uppercase tracking-[0.16em] text-faint" htmlFor="contract">
            Contract address
          </label>
          <input
            id="contract"
            className="field mt-1"
            spellCheck={false}
            placeholder="0x…"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              draftRef.current = e.target.value; // the panel must not overwrite what is being typed
              setNote("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") apply();
            }}
          />

          <label className="mt-4 block font-mono text-[10px] uppercase tracking-[0.16em] text-faint" htmlFor="network">
            Network
          </label>
          <select
            id="network"
            className="field mt-1 cursor-pointer"
            value={networkKey || config?.network.key || ""}
            onChange={(e) => setNetworkKey(e.target.value)}
          >
            {(config?.networks ?? []).map((n) => (
              <option key={n.key} value={n.key}>
                {n.label}
              </option>
            ))}
          </select>

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={apply}>
              Apply
            </button>
            <button type="button" className="btn btn-quiet" onClick={clear}>
              Reset
            </button>
          </div>
          {(note || error) && (
            <p className="mt-3 font-sans text-[12px] leading-relaxed text-seal-red">{note || error}</p>
          )}

          <dl className="mt-5 space-y-1.5 font-mono text-[11px] text-graphite">
            <div className="flex justify-between gap-3">
              <dt className="text-faint">Chain</dt>
              <dd>{config?.network.chainId ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-faint">Source</dt>
              <dd className="truncate">{config?.source ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-faint">Launcher</dt>
              <dd>{config?.launcher.configured ? "set" : "not set"}</dd>
            </div>
          </dl>

          {config?.network.explorer && config?.address && (
            <a
              className="mt-4 inline-block font-mono text-[11px] text-seal-green underline decoration-rule underline-offset-4 hover:decoration-seal-green"
              href={`${config.network.explorer}/address/${config.address}`}
              target="_blank"
              rel="noreferrer"
            >
              Open in the explorer
            </a>
          )}
          {override && (
            <button
              type="button"
              className="mt-4 block font-mono text-[11px] text-graphite underline decoration-rule underline-offset-4 hover:text-ink"
              onClick={clear}
            >
              Forget the address typed here
            </button>
          )}
        </section>

        <WalletPanel />

        <div className="mt-auto border-t border-rule pt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
          {config?.network.label ?? "—"} · testnet
        </div>
      </div>
    </aside>
  );
}

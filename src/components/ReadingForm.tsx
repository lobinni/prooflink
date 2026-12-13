"use client";

import { useState } from "react";
import { useConnection } from "./ConnectionProvider";
import { useAction } from "./useAction";
import LoadSample from "./LoadSample";

/**
 * Opening a reading: the three values a reading takes, filled by hand or loaded from a sample board. A sample only
 * ever fills what is still empty.
 */
export default function ReadingForm() {
  const { ready, config } = useConnection();
  const { busy, outcome, run, explorer } = useAction();
  const [token, setToken] = useState("");
  const [block, setBlock] = useState("");
  const [page, setPage] = useState("");

  const valid =
    /^0x[0-9a-fA-F]{40}$/.test(token.trim()) && /^\d{1,12}$/.test(block.trim()) && /^https:\/\/\S+/.test(page.trim());

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid || busy) return;
    void run("check", [token.trim(), Number(block.trim()), page.trim()]);
  };

  const filled = (["token", "block", "page"] as const).filter((key) =>
    key === "token" ? Boolean(token.trim()) : key === "block" ? Boolean(block.trim()) : Boolean(page.trim()),
  );

  return (
    <section id="reading" className="scroll-mt-6 border-t border-rule px-6 pb-16 pt-10 lg:px-12">
      <div className="label-rule">02 — Open a reading</div>

      <div className="mt-5 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
        <div>
          <h2 className="max-w-xl font-display text-[clamp(1.9rem,3.4vw,2.9rem)] font-semibold leading-[1.06] tracking-tight">
            Point the contract at one page of one launch.
          </h2>
          <p className="mt-4 max-w-xl font-sans text-[15px] leading-relaxed text-graphite">
            The launch block fixes which launch is read; the page must be on the website that launch names. Validators
            take the creator and the claimed channels from the chain, never from this form.
          </p>

          <div className="mt-6">
            <LoadSample
              filled={[...filled]}
              onApply={(fields) => {
                if (fields.token) setToken(String(fields.token));
                if (fields.block !== undefined && fields.block !== "") setBlock(String(fields.block));
                if (fields.page) setPage(String(fields.page));
              }}
            />
            <p className="mt-3 max-w-md font-sans text-[12.5px] leading-relaxed text-faint">
              A sample fills the empty fields with values from this deployment or from the chain. It never overwrites
              what you have typed, and it never invents a result.
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="border-t border-ink pt-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">Token address</span>
              <input
                className="field mt-1"
                value={token}
                spellCheck={false}
                placeholder="0x…"
                onChange={(e) => setToken(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">Launch block</span>
              <input
                className="field mt-1"
                value={block}
                inputMode="numeric"
                placeholder="123456"
                onChange={(e) => setBlock(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">Page on that site</span>
              <input
                className="field mt-1"
                value={page}
                placeholder="https://…"
                onChange={(e) => setPage(e.target.value)}
              />
            </label>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <button className="btn" type="submit" disabled={!ready || !valid || Boolean(busy)}>
              {busy === "check" ? "Reading…" : "Run the reading"}
            </button>
            <span className="font-mono text-[11px] text-faint">
              {config?.configured ? `on ${config.network.label}` : "no contract configured"}
            </span>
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
            </div>
          )}
        </form>
      </div>
    </section>
  );
}

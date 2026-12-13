"use client";

import { useEffect, useRef, useState } from "react";

export type SampleBoard = {
  id: string;
  title: string;
  summary: string;
  fields: { token: string; block: number | string; page: string; amount: string };
  expected: string;
  discovered?: boolean;
};

type Props = {
  /** Fills only the fields that are still empty, the way a new board starts out. */
  onApply: (fields: Partial<SampleBoard["fields"]>) => void;
  /** Fields the current form already holds; samples never overwrite what a visitor typed. */
  filled: (keyof SampleBoard["fields"])[];
  label?: string;
};

/**
 * Loads a sample board into the empty fields of a form. It fills inputs — never results — and every value it writes
 * comes from the deployment or from the chain, so a loaded board is live data rather than a fixture.
 */
export default function LoadSample({ onApply, filled, label = "Load sample" }: Props) {
  const [open, setOpen] = useState(false);
  const [boards, setBoards] = useState<SampleBoard[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || boards.length) return;
    let cancelled = false;
    fetch("/api/samples")
      .then(async (res) => {
        const body = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(String(body.error ?? "Samples could not be loaded."));
          return;
        }
        setBoards((body.boards ?? []) as SampleBoard[]);
      })
      .catch(() => !cancelled && setError("Samples could not be loaded."));
    return () => {
      cancelled = true;
    };
  }, [open, boards.length]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const apply = (board: SampleBoard) => {
    const fields = Object.fromEntries(
      Object.entries(board.fields).filter(([key]) => !filled.includes(key as keyof SampleBoard["fields"])),
    ) as Partial<SampleBoard["fields"]>;
    const skipped = Object.keys(fields).length === 0;
    onApply(fields);
    setNote(skipped ? "Every field was already filled, so nothing was overwritten." : `Loaded “${board.title}”.`);
    setOpen(false);
  };

  return (
    <div className="relative inline-block" ref={wrap}>
      <button type="button" className="btn btn-quiet" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {label}
      </button>

      {open && (
        <div className="absolute left-0 top-[calc(100%+8px)] z-30 w-[min(30rem,80vw)] border border-ink bg-paper shadow-[6px_6px_0_rgba(23,20,15,0.08)]">
          <div className="border-b border-rule px-4 py-3 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
            Sample boards
          </div>
          {error && <p className="px-4 py-3 font-sans text-[13px] text-seal-red">{error}</p>}
          {!error && boards.length === 0 && (
            <p className="skeleton px-4 py-4 font-sans text-[13px] text-graphite">Loading the boards…</p>
          )}
          <ul className="max-h-[22rem] overflow-y-auto">
            {boards.map((board) => (
              <li key={board.id} className="border-b border-rule-soft last:border-b-0">
                <button
                  type="button"
                  className="block w-full px-4 py-3 text-left transition-colors hover:bg-paper-deep"
                  onClick={() => apply(board)}
                >
                  <span className="block font-display text-[16px] font-semibold">{board.title}</span>
                  <span className="mt-1 block font-sans text-[13px] leading-snug text-graphite">{board.summary}</span>
                  <span className="mt-1.5 block font-sans text-[12.5px] leading-snug text-faint">
                    Expected: {board.expected}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {note && <p className="mt-2 font-sans text-[12.5px] text-seal-green">{note}</p>}
    </div>
  );
}

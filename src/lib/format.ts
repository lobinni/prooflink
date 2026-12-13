// Human-facing formatting: figures the ledger can align and words a reader can act on.
// The target is ES2017, so every BigInt is constructed rather than written as a literal.

export const GEN_DECIMALS = 18;

const ZERO = BigInt(0);
const TEN = BigInt(10);

/** "1000000000000000000" -> "1.0000". The contract stores whole GEN units as integers. */
export function fromWei(value: string | number | bigint, digits = 4): string {
  try {
    const whole = BigInt(String(value ?? "0"));
    const base = TEN ** BigInt(GEN_DECIMALS);
    const negative = whole < ZERO;
    const abs = negative ? -whole : whole;
    const integer = (abs / base).toString();
    const fraction = (abs % base).toString().padStart(GEN_DECIMALS, "0").slice(0, digits);
    const trimmed = fraction.replace(/0+$/, "");
    return `${negative ? "-" : ""}${integer}${trimmed ? `.${trimmed}` : ""}`;
  } catch {
    return "0";
  }
}

export function toWei(gen: string | number): bigint {
  const text = String(gen ?? "0").trim();
  if (!/^\d+(\.\d+)?$/.test(text)) return ZERO;
  const [integer, fraction = ""] = text.split(".");
  const padded = (fraction + "0".repeat(GEN_DECIMALS)).slice(0, GEN_DECIMALS);
  return BigInt(integer) * TEN ** BigInt(GEN_DECIMALS) + BigInt(padded || "0");
}

export function shortAddress(value: string | null | undefined, size = 6): string {
  if (!value) return "—";
  const text = String(value);
  return text.length <= size * 2 + 2 ? text : `${text.slice(0, size + 2)}…${text.slice(-size)}`;
}

/** "2026-01-01T12:00:00" -> "01 Jan 2026, 12:00"; empty -> "—" */
export function stamp(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value.includes("T") ? value : `${value}Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/** "in two hours" / "open now" for a period that is still running. */
export function until(value: string | null | undefined, now = new Date()): string {
  if (!value) return "—";
  const target = new Date(value.includes("T") ? value : `${value}Z`);
  if (Number.isNaN(target.getTime())) return value;
  const minutes = Math.round((target.getTime() - now.getTime()) / 60000);
  if (minutes <= 0) return "open now";
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `in ${hours} h`;
  return `in ${Math.round(hours / 24)} d`;
}


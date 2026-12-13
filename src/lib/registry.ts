// Shapes the JSON the contract returns into the records the interface renders. Pure functions, so the tests can
// exercise them without a network.

export type Link = {
  token: string;
  block: number;
  creator: string;
  config: number;
  launch_tx: string;
  metadata_sha256: string;
  website: string;
  claimed_x: string;
  claimed_tg: string;
  page_url: string;
  status: "LINKED" | "NOT_LINKED" | "UNCLEAR" | "CHALLENGED" | string;
  reason: string;
  x_linked: boolean;
  tg_linked: boolean;
  title: string;
  quote: string;
  evidence: string;
  text_chars: number;
  checked_at: string;
  linked_at: string;
  bond: string;
  unbond_after: string;
  stake_for: string;
  challenger: string;
  stake: string;
  challenge_until: string;
  settle_tries: number;
  n_rulings: number;
  index: number;
};

export type Ruling = {
  n: number;
  kind: "check" | "challenge" | "settle" | string;
  at: string;
  by: string;
  page_url: string;
  change: string;
  outcome: string;
  reason: string;
  state: string;
  role: string;
  title: string;
  quote: string;
  text_chars: number;
  address_on_page: number;
  site_x: string[];
  site_tg: string[];
  x_linked: boolean;
  tg_linked: boolean;
};

export type Totals = { links: number; held: string; owed: string; withdrawn: string };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function parseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string") return (raw as T) ?? fallback;
  try {
    const parsed = JSON.parse(raw);
    return (parsed ?? fallback) as T;
  } catch {
    return fallback;
  }
}

/** The contract answers `null` for a token it has never seen; the interface shows an empty ledger instead. */
export function normalizeLinks(payload: unknown): { total: number; links: Link[] } {
  const data = parseJson<{ total?: number; links?: Link[] }>(payload as string, { total: 0, links: [] });
  const links = Array.isArray(data.links) ? data.links.filter((l) => isObject(l) && typeof l.token === "string") : [];
  return { total: Number(data.total ?? links.length), links };
}

export function normalizeLink(payload: unknown): Link | null {
  const data = parseJson<Link | null>(payload as string, null);
  return isObject(data) && typeof data.token === "string" ? (data as Link) : null;
}

export function normalizeRulings(payload: unknown): { total: number; rulings: Ruling[] } {
  const data = parseJson<{ total?: number; rulings?: Ruling[] }>(payload as string, { total: 0, rulings: [] });
  const rulings = Array.isArray(data.rulings) ? data.rulings.filter((r) => isObject(r) && typeof r.n === "number") : [];
  return { total: Number(data.total ?? rulings.length), rulings };
}

export function normalizeTotals(payload: unknown): Totals {
  const data = parseJson<Partial<Totals>>(payload as string, {});
  return {
    links: Number(data.links ?? 0),
    held: String(data.held ?? "0"),
    owed: String(data.owed ?? "0"),
    withdrawn: String(data.withdrawn ?? "0"),
  };
}

/** A bond can be requested back only while the exit wait is running. */
export function exitRunning(link: Pick<Link, "unbond_after">): boolean {
  return Boolean(link.unbond_after);
}

/** The rules a caller hits before sending anything, so the interface can explain a refusal in words. */
export function preflight(
  fn: "check" | "bond" | "unbond" | "release" | "challenge" | "settle",
  link: Link | null,
  who: string,
): string {
  if (fn !== "check" && !link) return "There is no reading for this token yet: run a check first.";
  if (!link) return "";
  const team = who && link.creator ? who.toLowerCase() === link.creator.toLowerCase() : false;
  if (fn === "check" && link.status === "CHALLENGED")
    return "This link is being challenged: settle the challenge before reading it again.";
  if (fn === "bond" && !team) return "Only the wallet that launched this token can bond it.";
  if (fn === "bond" && link.status !== "LINKED") return "Only a linked claim can be bonded.";
  if (fn === "bond" && exitRunning(link)) return "This bond is already being released.";
  if ((fn === "unbond" || fn === "release") && !team) return "Only the wallet that launched this token can move its bond.";
  if (fn === "unbond" && !Number(link.bond)) return "There is no bond to release.";
  if (fn === "release" && !exitRunning(link)) return "The bond is not being released.";
  if (fn === "release" && link.status === "CHALLENGED") return "Settle the open challenge first.";
  if (fn === "challenge" && team) return "The team cannot challenge its own link.";
  if (fn === "challenge" && (link.status !== "LINKED" && link.status !== "UNCLEAR") || (fn === "challenge" && !Number(link.bond)))
    return "Only a bonded linked or unclear claim can be challenged.";
  if (fn === "settle" && link.status !== "CHALLENGED") return "There is no open challenge to settle.";
  return "";
}

// Contract reads, cached for a few seconds at the edge and recorded in PostgreSQL.
//
// Reading here rather than in the visitor's browser keeps the network's read budget for the visitor's own
// transactions, and lets another application read a token's claim through the same route.

import { resolveConnection } from "@/lib/config";
import { readView } from "@/lib/genlayer";
import { normalizeLink, normalizeLinks, normalizeRulings, normalizeTotals } from "@/lib/registry";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  Vary: "Origin",
};
const FRESH = { ...CORS, "Cache-Control": "public, s-maxage=15, stale-while-revalidate=45" };
const NO_STORE = { ...CORS, "Cache-Control": "no-store" };

const CACHE_SECONDS = 15;

async function remember(connection: ReturnType<typeof resolveConnection>, view: string, key: string, payload: unknown) {
  try {
    const { db } = await import("@/db");
    const { registrySnapshots } = await import("@/db/schema");
    const { sql } = await import("drizzle-orm");
    await db
      .insert(registrySnapshots)
      .values({
        contract: connection.address,
        network: connection.network.key,
        view,
        key,
        payload: payload as object,
        fetchedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [registrySnapshots.contract, registrySnapshots.view, registrySnapshots.key],
        set: { payload: payload as object, fetchedAt: new Date() },
        setWhere: sql`${registrySnapshots.fetchedAt} < now() - interval '15 seconds'`,
      });
  } catch {
    // the cache is a convenience: a database problem must not break a read
  }
}

async function recent(connection: ReturnType<typeof resolveConnection>, view: string, key: string) {
  try {
    const { db } = await import("@/db");
    const { registrySnapshots } = await import("@/db/schema");
    const { and, eq, gte, desc } = await import("drizzle-orm");
    const rows = await db
      .select()
      .from(registrySnapshots)
      .where(
        and(
          eq(registrySnapshots.contract, connection.address),
          eq(registrySnapshots.view, view),
          eq(registrySnapshots.key, key),
          gte(registrySnapshots.fetchedAt, new Date(Date.now() - CACHE_SECONDS * 1000)),
        ),
      )
      .orderBy(desc(registrySnapshots.fetchedAt))
      .limit(1);
    return rows[0]?.payload ?? null;
  } catch {
    return null;
  }
}

/** The credit balance of a connected wallet, in GEN as a decimal string. */
async function readCredit(connection: ReturnType<typeof resolveConnection>, address: string): Promise<string | null> {
  try {
    const raw = await readView(connection, "credit_of", [address]);
    const value = JSON.parse(raw);
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const view = query.get("view") ?? "links";
  const token = query.get("token");
  const contract = query.get("contract");
  const network = query.get("network");
  const start = Number(query.get("start") ?? "0");
  const limit = Number(query.get("limit") ?? "25");

  if (!Number.isInteger(start) || start < 0 || start > 100000) {
    return Response.json({ error: "The starting offset must be a whole number." }, { status: 400, headers: NO_STORE });
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 25) {
    return Response.json({ error: "A page holds at most 25 entries." }, { status: 400, headers: NO_STORE });
  }
  if (token && !/^0x[0-9a-fA-F]{40}$/.test(token)) {
    return Response.json({ error: "That is not a token address." }, { status: 400, headers: NO_STORE });
  }
  if (!["links", "rulings", "summary"].includes(view)) {
    return Response.json({ error: "Unknown view." }, { status: 400, headers: NO_STORE });
  }
  if (view === "rulings" && !token) {
    return Response.json({ error: "Rulings need a token address." }, { status: 400, headers: NO_STORE });
  }
  const account = query.get("account");
  if (account && !/^0x[0-9a-fA-F]{40}$/.test(account)) {
    return Response.json({ error: "That is not a wallet address." }, { status: 400, headers: NO_STORE });
  }

  const connection = resolveConnection(contract, network);
  if (!connection.address) {
    return Response.json(
      {
        error:
          "No contract address is configured yet. Deploy the contract, or enter an address in the connection panel.",
        source: connection.source,
      },
      { status: 503, headers: NO_STORE },
    );
  }

  const key = `${view}:${token ?? "*"}:${start}:${limit}`;
  const cached = await recent(connection, view, key);
  if (cached) {
    return Response.json({ ...cached, cached: true, fetchedAt: new Date().toISOString() }, { headers: FRESH });
  }

  try {
    if (view === "rulings" && token) {
      const payload = await readView(connection, "list_rulings", [token, start, limit]);
      const data = normalizeRulings(payload);
      await remember(connection, view, key, data);
      return Response.json({ ...data, cached: false, fetchedAt: new Date().toISOString() }, { headers: FRESH });
    }

    if (view === "summary") {
      const [totals, credit] = await Promise.all([
        readView(connection, "totals", []),
        account ? readCredit(connection, account) : Promise.resolve(null),
      ]);
      const data = { ...normalizeTotals(totals), credit };
      await remember(connection, view, key, data);
      return Response.json({ ...data, cached: false, fetchedAt: new Date().toISOString() }, { headers: FRESH });
    }

    if (token) {
      const payload = await readView(connection, "get_link", [token]);
      const link = normalizeLink(payload);
      await remember(connection, view, key, { link });
      return Response.json({ link, cached: false, fetchedAt: new Date().toISOString() }, { headers: FRESH });
    }

    const [listing, totals] = await Promise.all([
      readView(connection, "list_links", [start, limit]),
      readView(connection, "totals", []),
    ]);
    const data = { ...normalizeLinks(listing), totals: normalizeTotals(totals) };
    await remember(connection, view, key, data);
    return Response.json({ ...data, cached: false, fetchedAt: new Date().toISOString() }, { headers: FRESH });
  } catch (err) {
    console.error("registry read failed:", err);
    return Response.json(
      { error: String((err as Error)?.message || err) },
      { status: 503, headers: NO_STORE },
    );
  }
}

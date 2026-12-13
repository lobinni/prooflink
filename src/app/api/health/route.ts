import { db, hasDatabase } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * Health of the deployment. The application needs no database to serve the ledger: without one this reports that
 * plainly instead of failing, because the cache and the log are optional.
 */
export async function GET() {
  if (!hasDatabase) {
    return Response.json({
      ok: true,
      database: false,
      note: "No database configured. Reads and writes to the contract work; the read cache and the action log are skipped.",
    });
  }
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, database: true });
  } catch {
    return Response.json({ ok: false, database: true, error: "The database could not be reached." }, { status: 500 });
  }
}

// Two tables: a short-lived cache of contract reads, and a log of every write the interface submitted.
// Both are keyed by contract address, so replacing the address never mixes two deployments.

import { jsonb, pgTable, serial, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";

export const registrySnapshots = pgTable(
  "registry_snapshots",
  {
    id: serial("id").primaryKey(),
    contract: varchar("contract", { length: 42 }).notNull(),
    network: varchar("network", { length: 32 }).notNull(),
    view: varchar("view", { length: 24 }).notNull(),
    key: varchar("key", { length: 80 }).notNull(),
    payload: jsonb("payload").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("registry_snapshots_key").on(table.contract, table.view, table.key)],
);

export const actionLog = pgTable("action_log", {
  id: serial("id").primaryKey(),
  contract: varchar("contract", { length: 42 }).notNull(),
  network: varchar("network", { length: 32 }).notNull(),
  action: varchar("action", { length: 16 }).notNull(),
  subject: varchar("subject", { length: 80 }).notNull(),
  transaction: varchar("transaction", { length: 80 }),
  outcome: varchar("outcome", { length: 24 }).notNull(),
  detail: text("detail"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
});

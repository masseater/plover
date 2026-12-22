import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * @hime5 plover.drizzle-d1.flow-steps
 * @stability experimental
 */
export const ploverFlowSteps = sqliteTable(
  "plover_flow_steps",
  {
    flow: text().notNull(),
    subject: text().notNull(),
    step: integer().notNull(),
  },
  (table) => [primaryKey({ columns: [table.flow, table.subject] })],
);

/**
 * @hime5 plover.drizzle-d1.outbox
 * @stability experimental
 */
export const ploverOutbox = sqliteTable("plover_outbox", {
  id: integer().primaryKey({ autoIncrement: true }),
  topic: text().notNull(),
  body: text().notNull(),
});

/**
 * @hime5 plover.drizzle-d1.audit-log
 * @stability experimental
 */
export const ploverAuditLog = sqliteTable("plover_audit_log", {
  id: integer().primaryKey({ autoIncrement: true }),
  timestamp: text().notNull(),
  traceId: text("trace_id").notNull(),
  actor: text().notNull(),
  command: text().notNull(),
  args: text().notNull(),
  outcome: text().notNull(),
});

/**
 * @hime5 plover.drizzle-d1.erasures
 * @stability experimental
 */
export const ploverErasures = sqliteTable("plover_erasures", {
  subject: text().primaryKey(),
  requestedAt: integer("requested_at").notNull(),
});

/**
 * @hime5 plover.drizzle-d1.deletion-receipts
 * @stability experimental
 */
export const ploverDeletionReceipts = sqliteTable("plover_deletion_receipts", {
  id: integer().primaryKey({ autoIncrement: true }),
  subjectDigest: text("subject_digest").notNull(),
  requestedAt: integer("requested_at").notNull(),
  erasedAt: integer("erased_at").notNull(),
});

/** @hime5 plover.drizzle-d1.tables */
const TABLES = {
  ploverAuditLog,
  ploverDeletionReceipts,
  ploverErasures,
  ploverFlowSteps,
  ploverOutbox,
};

/** @stability experimental */
export const ploverTables = (): typeof TABLES => TABLES;

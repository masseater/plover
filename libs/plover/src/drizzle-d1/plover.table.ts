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

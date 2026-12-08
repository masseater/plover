import { text } from "drizzle-orm/sqlite-core";

/** @hime5 like-pattern.column.search-key-columns */
export const searchKeyColumns = {
  searchKey: text("search_key").notNull().default(""),
};

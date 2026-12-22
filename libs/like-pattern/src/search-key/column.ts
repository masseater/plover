import { text } from "drizzle-orm/sqlite-core";

/** @hime5 like-pattern.column.search-key-columns */
const SEARCH_KEY_COLUMNS = {
  searchKey: text("search_key").notNull().default(""),
};

export const searchKeyColumns = (): typeof SEARCH_KEY_COLUMNS => SEARCH_KEY_COLUMNS;

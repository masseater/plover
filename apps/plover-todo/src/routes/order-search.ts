import { sortBy } from "@r_masseater/plover";
import { Schema } from "effect";

/**
 * @hime5 plover-todo.routes.order-search
 * @stability experimental
 */
export const ORDER_SEARCH = {
  item: Schema.optionalKey(Schema.String),
  state: Schema.optionalKey(Schema.Literals(["waiting", "shipped"])),
  least: Schema.optionalKey(Schema.FiniteFromString),
  sort: sortBy(["item", "total"], "item"),
};

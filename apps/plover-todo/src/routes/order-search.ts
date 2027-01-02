import { sortBy } from "@r_masseater/plover";
import { Schema } from "effect";

/**
 * @hime5 plover-todo.routes.order-state
 * @internal
 */
export const ORDER_STATE = { waiting: "waiting", shipped: "shipped" } as const;

/**
 * @hime5 plover-todo.routes.order-search
 * @stability experimental
 */
export const ORDER_SEARCH = {
  item: Schema.optionalKey(Schema.String),
  state: Schema.optionalKey(Schema.Enum(ORDER_STATE)),
  least: Schema.optionalKey(Schema.FiniteFromString),
  sort: sortBy(["item", "total"], "item"),
};

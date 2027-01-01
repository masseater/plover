import { infiniteQueryService, ownerAccess } from "@r_masseater/plover";
import { Schema } from "effect";

import { ORDER_SEARCH } from "#/routes/index.ts";

/** @hime5 plover-todo.list-orders.order */
const Order = Schema.Struct({
  id: Schema.String,
  item: Schema.String,
  state: Schema.Literals(["waiting", "shipped"]),
  total: Schema.Finite,
});

/** @stability experimental */
export class ListOrders extends infiniteQueryService<ListOrders>()({
  args: ORDER_SEARCH,
  access: ownerAccess(),
  page: Schema.Struct({ orders: Schema.Array(Order), next: Schema.OptionFromNullOr(Schema.Int) }),
  items: ({ orders }) => orders,
  key: ({ id }) => id,
  cursor: Schema.Int,
  next: ({ next }) => next,
  staleTime: 0,
}) {}

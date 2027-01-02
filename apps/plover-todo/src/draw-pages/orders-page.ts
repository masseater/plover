import { formatNumber, verbatim } from "@r_masseater/plover";
import { Heading, Main, QueryList } from "@r_masseater/plover/ui";
import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { ListOrders } from "#/draw-pages/orders/index.ts";
import { messages } from "#/messages.ts";
import { TodoRoute } from "#/routes/index.ts";

const { text } = messages;

/** @hime5 plover-todo.orders.message */
const OrdersMessage = UiSchema.TaggedEnum({ AskedMore: {} });

/** @stability experimental */
export const OrdersPage = Html.component({
  name: "OrdersPage",
  props: Schema.Struct({ route: TodoRoute.subset(["Orders"]) }),
  model: Schema.Struct({}),
  message: OrdersMessage,
  queries: { orders: { query: ListOrders, args: ({ props }) => props.route.search } },
}).make({
  init: () => ({}),
  update: { AskedMore: (step) => step.loadMore("orders") },
  view: (html) =>
    Main(html).children(
      Heading(html, { level: 1 }).children(text("orders")),
      QueryList(html, {
        query: ListOrders,
        result: html.queries.orders,
        routes: TodoRoute,
        route: html.props.route,
        label: text("orders"),
        empty: text("noOrders"),
        columns: {
          item: { label: text("item"), cell: (_cell, { item }) => verbatim(item) },
          state: { label: text("state"), cell: (_cell, { state }) => text(state) },
          total: {
            label: text("total"),
            numeric: true,
            cell: (_cell, { total }) => formatNumber(total),
          },
        },
        filters: {
          item: { label: text("item") },
          state: {
            label: text("state"),
            choices: { waiting: text("waiting"), shipped: text("shipped") },
          },
          least: { label: text("least") },
        },
        onMore: OrdersMessage.AskedMore(),
      }),
    ),
});

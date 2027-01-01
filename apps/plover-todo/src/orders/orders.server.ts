import { readSort } from "@r_masseater/plover";
import { Array as Arr, Effect, Number as Num, Option, Order, String as Str, pipe } from "effect";

import { ListOrders } from "./list-orders.ts";

type OrderPage = typeof ListOrders.success.value.Type;

type Ordered = OrderPage["orders"][number];

type OrderArgs = typeof ListOrders.args.Type;

/** @hime5 plover-todo.orders.server.items */
const ITEMS = ["Notebook", "Pencil", "Eraser"] as const;

/** @hime5 plover-todo.orders.server.none */
const NONE = 0;

/** @hime5 plover-todo.orders.server.count */
const COUNT = 45;

/** @hime5 plover-todo.orders.server.page-size */
const PAGE_SIZE = 20;

/** @hime5 plover-todo.orders.server.price */
const PRICE = 110;

/** @hime5 plover-todo.orders.server.wait-every */
const WAIT_EVERY = 4;

const orderAt = (index: number): Ordered => {
  const item = ITEMS[index % ITEMS.length] ?? "Notebook";
  const shared = { id: `order-${index}`, item: `${item} ${index}`, total: index * PRICE };
  if (index % WAIT_EVERY === NONE) {
    return { ...shared, state: "waiting" };
  }
  return { ...shared, state: "shipped" };
};

/** @hime5 plover-todo.orders.server.orders */
const ORDERS = Arr.makeBy(COUNT, orderAt);

/** @hime5 plover-todo.orders.server.by */
const BY = {
  item: Order.mapInput(Order.String, ({ item }: Ordered) => item),
  total: Order.mapInput(Order.Number, ({ total }: Ordered) => total),
};

const wanted =
  ({ item = "", state: kept, least = NONE }: OrderArgs) =>
  (order: Ordered): boolean =>
    pipe(order.item, Str.includes(item)) &&
    order.total >= least &&
    (kept ?? order.state) === order.state;

const sorted = (sort: OrderArgs["sort"]): Order.Order<Ordered> => {
  const { column, descending } = readSort(sort);
  if (descending) {
    return Order.flip(BY[column]);
  }
  return BY[column];
};

/**
 * @hime5 plover-todo.orders.server.list-orders-live
 * @stability experimental
 */
export const ListOrdersLive = ListOrders.toLayer((args, cursor) => {
  const from = Option.getOrElse(cursor, () => NONE);
  const found = pipe(ORDERS, Arr.filter(wanted(args)), Arr.sortBy(sorted(args.sort)));
  const next = Option.liftPredicate(Num.sum(from, PAGE_SIZE), (end) => end < found.length);
  return Effect.succeed({ orders: pipe(found, Arr.drop(from), Arr.take(PAGE_SIZE)), next });
});

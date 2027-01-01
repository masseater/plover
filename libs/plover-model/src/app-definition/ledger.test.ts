import { Schema } from "effect";
import { Route } from "effect/ui";
import { expectTypeOf, test } from "vite-plus/test";

import type { WithLedger } from "./app.ts";
import type { Public } from "./site.ts";

/** @hime5 plover.model.ledger.test.served */
const Served = Route.union({
  Home: Route.make("/"),
  Post: Route.make("/posts/:id", { params: { id: Schema.String } }),
  Lost: Route.make("/*"),
});

type ServedRoutes = typeof Served;

/** @hime5 plover.model.ledger.test.base */
interface Base {
  readonly origin: "https://example.com";
  readonly image: "/og.png";
  readonly indexed: true;
}

/** @hime5 plover.model.ledger.test.all */
interface All extends Base {
  readonly routes: readonly ["/", "/posts/:id"];
}

/** @hime5 plover.model.ledger.test.missing */
interface Missing extends Base {
  readonly routes: readonly ["/"];
}

/** @hime5 plover.model.ledger.test.stale */
interface Stale extends Base {
  readonly routes: readonly ["/", "/posts/:id", "/old"];
}

/** @hime5 plover.model.ledger.test.moved */
interface Moved extends Stale {
  readonly redirects: { readonly "/old": "/" };
}

/** @hime5 plover.model.ledger.test.gone */
interface Gone extends Stale {
  readonly gone: readonly ["/old"];
}

/** @hime5 plover.model.ledger.test.widened */
interface Widened extends Base {
  readonly routes: readonly `/${string}`[];
}

test("every served route path listed in visibility.routes is accepted", () => {
  expectTypeOf<WithLedger<ServedRoutes, All>>().toEqualTypeOf<unknown>();
});

test("a route path the app serves but visibility.routes leaves out is refused, naming the path", () => {
  expectTypeOf<WithLedger<ServedRoutes, Missing>>().toEqualTypeOf<
    Readonly<{
      "plover needs every route path of the app in visibility.routes": "/posts/:id";
    }>
  >();
});

test("a listed route path the app no longer serves is refused until it is redirected or gone", () => {
  expectTypeOf<WithLedger<ServedRoutes, Stale>>().not.toEqualTypeOf<unknown>();
  expectTypeOf<WithLedger<ServedRoutes, Moved>>().toEqualTypeOf<unknown>();
  expectTypeOf<WithLedger<ServedRoutes, Gone>>().toEqualTypeOf<unknown>();
});

test("widened route paths cannot be checked, so they are refused", () => {
  expectTypeOf<WithLedger<ServedRoutes, Widened>>().not.toEqualTypeOf<unknown>();
});

test("an owner-only app has no ledger to keep", () => {
  expectTypeOf<WithLedger<ServedRoutes, "owner">>().toEqualTypeOf<unknown>();
  expectTypeOf<All>().toExtend<Public>();
});

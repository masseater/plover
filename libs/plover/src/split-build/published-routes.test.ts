import { expect, test } from "vite-plus/test";

import { nextLedger, unaccountedRoutes } from "./published-routes.ts";

/** @hime5 plover.published-routes.test.published */
const PUBLISHED = ["/", "/about", "/posts/:id"];

test("a published route the app dropped fails until it is redirected or marked gone", () => {
  expect(unaccountedRoutes(PUBLISHED, { routes: ["/", "/posts/:id"], retired: [] })).toStrictEqual([
    "/about",
  ]);
  expect(
    unaccountedRoutes(PUBLISHED, { routes: ["/", "/posts/:id"], retired: ["/about"] }),
  ).toStrictEqual([]);
});

test("the ledger keeps every route ever published and adds new ones in order", () => {
  expect(nextLedger(PUBLISHED, { routes: ["/", "/contact"], retired: ["/about"] })).toStrictEqual([
    "/",
    "/about",
    "/contact",
    "/posts/:id",
  ]);
});

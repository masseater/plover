import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { liveMarker } from "@r_masseater/plover/harness";
import { Array as Arr, Effect } from "effect";
import type { Page } from "playwright-core";
import { expect, test } from "vite-plus/test";

import { TodoRoute } from "#/routes/index.ts";

import { app } from "./app.ts";

const { built, withMiniflare, withBrowser } = ploverTodo;

/** @hime5 plover-todo.leaving.test.visits */
const VISITS = 10;

/** @hime5 plover-todo.leaving.test.destinations */
const DESTINATIONS = [app.routes.print(TodoRoute.About()), app.routes.print(TodoRoute.Failures())];

/** @hime5 plover-todo.leaving.test.change-of-mind */
const CHANGE_OF_MIND = `
(async () => {
  const paths = "${Arr.join(DESTINATIONS, " ")}".split(" ");
  for (let index = 0; index < 40; index += 1) {
    location.assign(paths[index % paths.length] + "?" + index);
    await new Promise((resolve) => setTimeout(resolve, 8));
  }
})()
`;

const live = (page: Page): Effect.Effect<unknown> =>
  Effect.promise(() => page.waitForSelector(`html[${liveMarker()}]`, { state: "attached" }));

const leave = (page: Page): Effect.Effect<void> =>
  live(page).pipe(
    Effect.andThen(Effect.promise(() => page.evaluate(CHANGE_OF_MIND)).pipe(Effect.ignoreCause)),
    Effect.andThen(Effect.promise(() => page.waitForLoadState("load"))),
  );

/** @hime5 plover-todo.leaving.test.opened */
const opened = Effect.gen(function* opened() {
  yield* built;
  const miniflare = yield* withMiniflare;
  const url = yield* Effect.promise(() => miniflare.ready);
  const browser = yield* withBrowser;
  const page = yield* Effect.promise(() => browser.newPage());
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  yield* Effect.promise(() => page.goto(url.href));
  return { errors, page };
});

test("a page left for one page and at once for another reports no error", () =>
  Effect.gen(function* left() {
    const { errors, page } = yield* opened;
    yield* Effect.forEach(
      Arr.makeBy(VISITS, () => page),
      leave,
      { concurrency: 1 },
    );

    expect(errors).toStrictEqual([]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

/** @hime5 plover-todo.leaving.test.outside */
const OUTSIDE = "/outside";

test("a page left for a page of the same site that is not in the app reports no error", () =>
  Effect.gen(function* outside() {
    const { errors, page } = yield* opened;
    yield* Effect.promise(() =>
      page.route(`**${OUTSIDE}`, (route) =>
        route.fulfill({ contentType: "text/html", body: "<!doctype html><h1>outside</h1>" }),
      ),
    );
    yield* live(page);
    yield* Effect.promise(() => page.evaluate(`location.assign("${OUTSIDE}")`));
    yield* Effect.promise(() => page.waitForSelector("text=outside"));
    yield* Effect.promise(() => page.evaluate("new Promise(requestAnimationFrame)"));

    expect(errors).toStrictEqual([]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

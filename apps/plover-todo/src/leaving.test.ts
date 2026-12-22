import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { liveMarker } from "@r_masseater/plover/harness";
import { Array as Arr, Effect } from "effect";
import type { Page } from "playwright-core";
import { expect, test } from "vite-plus/test";

import { TodoRoute } from "#/config/index.ts";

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

const leave = (page: Page): Effect.Effect<void> =>
  Effect.promise(() => page.waitForSelector(`html[${liveMarker()}]`, { state: "attached" })).pipe(
    Effect.andThen(Effect.promise(() => page.evaluate(CHANGE_OF_MIND)).pipe(Effect.ignoreCause)),
    Effect.andThen(Effect.promise(() => page.waitForLoadState("load"))),
  );

test("a page left for one page and at once for another reports no error", () =>
  Effect.gen(function* left() {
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
    yield* Effect.forEach(
      Arr.makeBy(VISITS, () => page),
      leave,
      { concurrency: 1 },
    );

    expect(errors).toStrictEqual([]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

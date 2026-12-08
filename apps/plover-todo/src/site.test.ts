import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { siteAnswers } from "./site.test.support.ts";
import { built, withMiniflare } from "./todos.test.support.ts";

/** @hime5 plover-todo.site.test.not-found */
const NOT_FOUND = 404;

/** @hime5 plover-todo.site.test.server-error */
const SERVER_ERROR = 500;

/** @hime5 plover-todo.site.test.ok */
const OK = 200;

test("plover serves what every app needs without app code: icons, a 404 and an error page, problem details, health, robots and a manifest", () =>
  Effect.gen(function* site() {
    yield* built;
    const miniflare = yield* withMiniflare;
    const answers = yield* siteAnswers(miniflare);

    expect(answers).toStrictEqual({
      icons: [true, true, true, true, true],
      problem: { status: NOT_FOUND, type: "application/problem+json" },
      broken: { status: SERVER_ERROR, page: true },
      health: OK,
      robots: "User-agent: *\nDisallow: /\n",
      manifest: "application/manifest+json",
      head: [true, true, true, true, true],
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

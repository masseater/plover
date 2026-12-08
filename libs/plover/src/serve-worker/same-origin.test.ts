import { Effect, Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";
import { expect, test } from "vite-plus/test";

import { sameOriginOnly } from "./same-origin.ts";

/** @hime5 plover.same-origin.test.site */
const SITE = "https://app.example";

/** @hime5 plover.same-origin.test.ok */
const OK = 200;

/** @hime5 plover.same-origin.test.forbidden */
const FORBIDDEN = 403;

/** @hime5 plover.same-origin.test.both */
const BOTH = { concurrency: "unbounded" } as const;

/** @hime5 plover.same-origin.test.app */
const app = HttpRouter.add("POST", "/_rpc", HttpServerResponse.text("ok")).pipe(
  Layer.provide(sameOriginOnly.layer),
);

const statusOf = (headers: Readonly<Record<string, string>>): Effect.Effect<number> =>
  Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(app, { disableLogger: true })),
    ({ handler }) =>
      Effect.promise(() =>
        handler(new Request(`${SITE}/_rpc`, { method: "POST", headers, body: "{}" })),
      ).pipe(Effect.map((response) => response.status)),
    ({ dispose }) => Effect.promise(dispose),
  );

test("an RPC call from the app's own pages or from a server without Origin reaches the RPC route", () =>
  Effect.gen(function* allowed() {
    const statuses = yield* Effect.all([statusOf({}), statusOf({ origin: SITE })], BOTH);

    expect(statuses).toStrictEqual([OK, OK]);
  }).pipe(Effect.runPromise));

test("an RPC call a browser sends from another site is refused before the RPC runs", () =>
  Effect.gen(function* refused() {
    const statuses = yield* Effect.all(
      [statusOf({ origin: "https://evil.example" }), statusOf({ origin: "null" })],
      BOTH,
    );

    expect(statuses).toStrictEqual([FORBIDDEN, FORBIDDEN]);
  }).pipe(Effect.runPromise));

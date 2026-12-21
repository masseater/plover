import { Effect, Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";
import { expect, test } from "vite-plus/test";

import { missingAssetsLayer } from "./missing-assets.ts";

/** @hime5 plover.missing-assets.test.ok */
const OK = 200;

/** @hime5 plover.missing-assets.test.missing */
const MISSING = 404;

/** @hime5 plover.missing-assets.test.page */
const page = HttpRouter.add("GET", "/*", HttpServerResponse.html("<p>page</p>"));

/** @hime5 plover.missing-assets.test.app */
const app = Layer.mergeAll(missingAssetsLayer, page);

const answer = (
  path: string,
): Effect.Effect<Readonly<{ status: number; type: string | null; cache: string | null }>> =>
  Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(app, { disableLogger: true })),
    ({ handler }) =>
      Effect.promise(() => handler(new Request(`https://app.example${path}`))).pipe(
        Effect.map((response) => ({
          status: response.status,
          type: response.headers.get("content-type"),
          cache: response.headers.get("cache-control"),
        })),
      ),
    ({ dispose }) => Effect.promise(dispose),
  );

test("a build asset that the serving version does not have answers 404 instead of a page, so an old tab fails fast", () =>
  Effect.gen(function* missing() {
    const chunk = yield* answer("/assets/app-a1b2c3.js");

    expect(chunk).toStrictEqual({ status: MISSING, type: "text/plain", cache: "no-store" });
  }).pipe(Effect.runPromise));

test("a page whose path only starts like the assets folder still renders", () =>
  Effect.gen(function* rendered() {
    const other = yield* answer("/assets-guide");

    expect(other.status).toBe(OK);
  }).pipe(Effect.runPromise));

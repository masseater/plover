import { DEFAULT_MAX_BODY_BYTES } from "@r_masseater/plover-model/limits";
import { Effect, Layer, String as Str } from "effect";
import type { HttpServerRequest } from "effect/http";
import { HttpRouter, HttpServerResponse } from "effect/http";
import { expect, test } from "vite-plus/test";

import { bodyLimited } from "./body-limit.ts";

/** @hime5 plover.body-limit.test.echo */
const echo = HttpRouter.add("POST", "/echo", ({ text }: HttpServerRequest.HttpServerRequest) =>
  text.pipe(Effect.map(HttpServerResponse.text), Effect.orDie),
);

/** @hime5 plover.body-limit.test.app */
const app = echo.pipe(Layer.provide(bodyLimited.layer));

const statusOf = (body: string): Effect.Effect<number> =>
  Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(app, { disableLogger: true })),
    ({ handler }) =>
      Effect.promise(() =>
        handler(new Request("https://app.example/echo", { method: "POST", body })),
      ),
    ({ dispose }) => Effect.promise(dispose),
  ).pipe(Effect.map(({ status }) => status));

test("a body that is too large is refused also when the request does not say how large it is", () =>
  Effect.gen(function* limited() {
    const fits = yield* statusOf(Str.repeat(DEFAULT_MAX_BODY_BYTES)("a"));
    const tooLarge = yield* statusOf(`${Str.repeat(DEFAULT_MAX_BODY_BYTES)("a")}b`);

    expect({ fits, tooLarge }).toStrictEqual({ fits: 200, tooLarge: 413 });
  }).pipe(Effect.runPromise));

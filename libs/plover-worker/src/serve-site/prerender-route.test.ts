import { PRERENDER_HEADER } from "@r_masseater/plover-model/framework-paths";
import { Effect } from "effect";
import { HttpRouter } from "effect/http";
import { expect, test } from "vite-plus/test";

import { prerenderLayer } from "./prerender-route.ts";

const statusFor = (url: string, headers: Readonly<Record<string, string>>): Effect.Effect<number> =>
  Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(prerenderLayer, { disableLogger: true })),
    ({ handler }) =>
      Effect.promise(() => handler(new Request(url, { headers }))).pipe(
        Effect.map(({ status }) => status),
      ),
    ({ dispose }) => Effect.promise(dispose),
  );

/** @hime5 plover.prerender-route.test.build */
const BUILD = { [PRERENDER_HEADER]: "1" };

test("only the build on this machine reads the app's graph, and a visitor who sends its header gets 404", () =>
  Effect.gen(function* listed() {
    expect({
      build: yield* statusFor("http://127.0.0.1:4173/_prerender", BUILD),
      plain: yield* statusFor("http://127.0.0.1:4173/_prerender", {}),
      visitor: yield* statusFor("https://app.example/_prerender", BUILD),
    }).toStrictEqual({ build: 200, plain: 404, visitor: 404 });
  }).pipe(Effect.runPromise));

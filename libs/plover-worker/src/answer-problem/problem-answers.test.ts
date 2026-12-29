import { Effect, Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";
import { expect, test } from "vite-plus/test";

import { problemAnswersLayer } from "./problem-answers.ts";

/** @hime5 plover.problem-answers.test.missing */
const MISSING = 404;

/** @hime5 plover.problem-answers.test.own */
const OWN = { error: "no such note" };

/** @hime5 plover.problem-answers.test.note */
const note = HttpServerResponse.json(OWN, { status: MISSING }).pipe(Effect.orDie);

/** @hime5 plover.problem-answers.test.page */
const page = HttpServerResponse.text("gone", { status: MISSING });

/** @hime5 plover.problem-answers.test.app */
const app = Layer.mergeAll(
  problemAnswersLayer,
  HttpRouter.add("GET", "/note", note),
  HttpRouter.add("GET", "/page", page),
);

const bodyFrom = (path: string): Effect.Effect<unknown> =>
  Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(app, { disableLogger: true })),
    ({ handler }) =>
      Effect.promise(() =>
        handler(
          new Request(`https://app.example${path}`, { headers: { accept: "application/json" } }),
        ),
      ).pipe(Effect.flatMap((response) => Effect.promise((): Promise<unknown> => response.json()))),
    ({ dispose }) => Effect.promise(dispose),
  );

test("a JSON client reads the app's own JSON failure as it is, and a problem in place of a page", () =>
  Effect.gen(function* read() {
    const answers = { note: yield* bodyFrom("/note"), page: yield* bodyFrom("/page") };

    expect(answers).toMatchObject({ note: OWN, page: { status: MISSING, instance: "/page" } });
  }).pipe(Effect.runPromise));

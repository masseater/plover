import { Effect, Layer } from "effect";
import { HttpRouter } from "effect/http";
import { expect, test } from "vite-plus/test";

import { speculationRulesFor } from "./speculation-rules.ts";

/** @hime5 plover.speculation-rules.test.rules */
const RULES = "https://app.example/_speculation-rules";

/** @hime5 plover.speculation-rules.test.ok */
const OK = 200;

/** @hime5 plover.speculation-rules.test.missing */
const MISSING = 404;

const fetched = (published: boolean): Effect.Effect<Response> =>
  Effect.acquireUseRelease(
    Effect.sync(() =>
      HttpRouter.toWebHandler(Layer.mergeAll(speculationRulesFor([{ published }])), {
        disableLogger: true,
      }),
    ),
    ({ handler }) => Effect.promise(() => handler(new Request(RULES))),
    ({ dispose }) => Effect.promise(dispose),
  );

test("serves the prerender rules of a published app as a speculation rules file", () =>
  Effect.gen(function* published() {
    const response = yield* fetched(true);

    expect(response.status).toBe(OK);
    expect(response.headers.get("content-type")).toBe("application/speculationrules+json");

    const rules: unknown = yield* Effect.promise(() => response.json());

    expect(rules).toStrictEqual({
      prerender: [{ where: { href_matches: "/*" }, eagerness: "moderate" }],
    });
  }).pipe(Effect.runPromise));

test("serves no rules file when no app is published", () =>
  Effect.gen(function* unpublished() {
    const response = yield* fetched(false);

    expect(response.status).toBe(MISSING);
  }).pipe(Effect.runPromise));

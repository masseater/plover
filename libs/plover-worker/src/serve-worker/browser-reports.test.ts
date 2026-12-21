import { Effect, Layer, Logger, References, Schema } from "effect";
import { HttpRouter } from "effect/http";
import { expect, test } from "vite-plus/test";

import { browserReports } from "./browser-reports.ts";

/** @hime5 plover.browser-reports.test.site */
const SITE = "https://app.example";

/** @hime5 plover.browser-reports.test.no-content */
const NO_CONTENT = 204;

/** @hime5 plover.browser-reports.test.bad */
const BAD = 400;

/** @hime5 plover.browser-reports.test.violation */
const violation = {
  type: "csp-violation",
  age: 10,
  url: `${SITE}/`,
  user_agent: "test",
  body: { blockedURL: "https://evil.example/x.js", effectiveDirective: "script-src-elem" },
};

const encode = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown));

const posted = (
  payload: unknown,
): Effect.Effect<Readonly<{ status: number; logged: readonly unknown[] }>, Schema.SchemaError> =>
  Effect.gen(function* post() {
    const body = yield* encode(payload);
    const logged: unknown[] = [];
    const capture = Logger.make(({ message, fiber }) => {
      logged.push({ message, annotations: fiber.getRef(References.CurrentLogAnnotations) });
    });
    const app = Layer.mergeAll(browserReports("/_reports"), Logger.layer([capture]));
    const status = yield* Effect.acquireUseRelease(
      Effect.sync(() => HttpRouter.toWebHandler(app, { disableLogger: true })),
      ({ handler }) =>
        Effect.promise(() =>
          handler(
            new Request(`${SITE}/_reports`, {
              method: "POST",
              headers: { "content-type": "application/reports+json" },
              body,
            }),
          ),
        ).pipe(Effect.map((response) => response.status)),
      ({ dispose }) => Effect.promise(dispose),
    );
    return { status, logged };
  });

test("a report the browser sends, such as a CSP violation, is logged with its type and page", () =>
  Effect.gen(function* reported() {
    const { status, logged } = yield* posted([violation]);

    expect(status).toBe(NO_CONTENT);
    expect(logged).toMatchObject([
      {
        message: ["browser.report"],
        annotations: {
          type: "csp-violation",
          url: `${SITE}/`,
          body: violation.body,
        },
      },
    ]);
  }).pipe(Effect.runPromise));

test("a body that is not a list of reports is refused", () =>
  Effect.gen(function* refused() {
    const { status, logged } = yield* posted({});

    expect(status).toBe(BAD);
    expect(logged).toStrictEqual([]);
  }).pipe(Effect.runPromise));

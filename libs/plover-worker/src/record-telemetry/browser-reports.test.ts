import { Array as Arr, Effect, Layer, Logger, References, Schema, String as Str } from "effect";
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

/** @hime5 plover.browser-reports.test.blocked-font */
const blockedFont = {
  type: "csp-violation",
  url: `${SITE}/`,
  body: { blockedURL: "data", disposition: "enforce", effectiveDirective: "font-src" },
};

/** @hime5 plover.browser-reports.test.too-many */
const TOO_MANY = 257;

/** @hime5 plover.browser-reports.test.too-long */
const TOO_LONG = 65_536;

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

test("a violation that Safari sends as a single report instead of a list is logged too", () =>
  Effect.gen(function* reportedAlone() {
    const { status, logged } = yield* posted(blockedFont);

    expect(status).toBe(NO_CONTENT);
    expect(logged).toMatchObject([
      {
        message: ["browser.report"],
        annotations: { type: "csp-violation", url: `${SITE}/`, body: blockedFont.body },
      },
    ]);
  }).pipe(Effect.runPromise));

test("a body that holds no report, too many or too long ones, or one about another site is refused", () =>
  Effect.gen(function* refused() {
    const empty = yield* posted({});
    const flood = yield* posted(Arr.replicate(violation, TOO_MANY));
    const huge = yield* posted({ ...violation, body: Str.repeat(TOO_LONG)("a") });
    const foreign = yield* posted([violation, { ...violation, url: "https://evil.example/" }]);

    expect([empty, flood, huge, foreign]).toStrictEqual([
      { status: BAD, logged: [] },
      { status: BAD, logged: [] },
      { status: BAD, logged: [] },
      { status: BAD, logged: [] },
    ]);
  }).pipe(Effect.runPromise));

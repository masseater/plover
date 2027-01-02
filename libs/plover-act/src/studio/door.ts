import type { Mode } from "@r_masseater/plover-theme/define-theme";
import { Array as Arr, Effect, Option, Record as Rec, Schema, String as Str, pipe } from "effect";
import type { Scope } from "effect";
import type { Browser, Page, Route } from "playwright-core";

import type { Playbill } from "#/billing/index.ts";
import { ActFailure } from "#/open-browser/index.ts";
import type * as replay from "#/replay/index.ts";

import type { Size } from "./screens.ts";

/**
 * @hime5 plover.plover-act.studio.door.stock
 * @internal
 */
export interface Stock {
  readonly file: (path: string) => Effect.Effect<Option.Option<Uint8Array>>;
}

/**
 * @hime5 plover.plover-act.studio.door.screen
 * @internal
 */
export interface Screen {
  readonly width: number;
  readonly height: number;
  readonly scheme: Mode;
}

type Replay = typeof replay;

/**
 * @hime5 plover.plover-act.studio.door.origin
 * @internal
 */
export const ORIGIN = "http://act.localhost";

/** @hime5 plover.plover-act.studio.door.types */
const TYPES: Readonly<Record<string, string>> = {
  js: "text/javascript",
  css: "text/css",
  svg: "image/svg+xml",
};

/** @hime5 plover.plover-act.studio.door.any-type */
const ANY_TYPE = "application/octet-stream";

/** @hime5 plover.plover-act.studio.door.blank */
const BLANK =
  '<!doctype html><html lang="en"><head><link rel="stylesheet" href="/theme.css"><link rel="stylesheet" href="/acts/act.css"></head><body></body></html>';

const typeOf = (path: string): string =>
  pipe(
    Arr.last(Str.split(path, ".")),
    Option.flatMap((extension) => Rec.get(TYPES, extension)),
    Option.getOrElse(() => ANY_TYPE),
  );

const answered = (stock: Stock, route: Route): Effect.Effect<void> => {
  const path = decodeURIComponent(new URL(route.request().url()).pathname);
  if (path === "/") {
    return Effect.promise(() => route.fulfill({ contentType: "text/html", body: BLANK }));
  }
  return stock.file(path).pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.promise(() => route.fulfill({ status: 404, body: "" })),
        onSome: (bytes) =>
          Effect.promise(() =>
            route.fulfill({ contentType: typeOf(path), body: Buffer.from(bytes) }),
          ),
      }),
    ),
  );
};

const failed = (cause: unknown): ActFailure =>
  ActFailure.make({ message: `The act threw while it played: ${String(cause)}` });

const asJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Array(Schema.Unknown)));

const evaluated = <Answer>(page: Page, script: string): Effect.Effect<Answer, ActFailure> =>
  Effect.tryPromise({ try: () => page.evaluate<Answer>(script), catch: failed });

/** @internal */
export const ask =
  <Name extends Exclude<keyof Replay, "open">>(name: Name) =>
  (
    page: Page,
    ...args: Parameters<Replay[Name]>
  ): Effect.Effect<Awaited<ReturnType<Replay[Name]>>, ActFailure> =>
    asJson(args).pipe(
      Effect.orDie,
      Effect.flatMap((json) =>
        evaluated<Awaited<ReturnType<Replay[Name]>>>(
          page,
          `import("/replay.js").then((replay) => replay.${name}(...${json}))`,
        ),
      ),
    );

/** @internal */
export const playbillIn = (page: Page): Effect.Effect<Playbill, ActFailure> =>
  evaluated<Playbill>(
    page,
    'Promise.all([import("/replay.js"), import("/acts.js")]).then(([replay, acts]) => replay.open(Object.fromEntries(Object.entries(acts))))',
  );

/** @internal */
export const reopened = (page: Page, [width, height]: Size): ReturnType<typeof playbillIn> =>
  Effect.promise(() => page.setViewportSize({ width, height })).pipe(
    Effect.andThen(Effect.promise(() => page.goto(ORIGIN))),
    Effect.andThen(playbillIn(page)),
  );

const frozen = Effect.fnUntraced(function* frozen(page: Page): Effect.fn.Return<void> {
  const session = yield* Effect.promise(() => page.context().newCDPSession(page));
  yield* Effect.promise(() => session.send("Animation.enable"));
  yield* Effect.promise(() => session.send("Animation.setPlaybackRate", { playbackRate: 0 }));
});

/** @internal */
export const pageAt = (
  browser: Browser,
  stock: Stock,
): ((input: Screen) => Effect.Effect<Page, ActFailure, Scope.Scope>) =>
  Effect.fnUntraced(function* page({
    width,
    height,
    scheme,
  }: Screen): Effect.fn.Return<Page, ActFailure, Scope.Scope> {
    const context = yield* Effect.acquireRelease(
      Effect.promise(() =>
        browser.newContext({
          viewport: { width, height },
          colorScheme: scheme,
          reducedMotion: "no-preference",
        }),
      ),
      (opened) => Effect.promise(() => opened.close()),
    );
    const opened = yield* Effect.promise(() => context.newPage());
    yield* frozen(opened);
    const services = yield* Effect.context();
    yield* Effect.promise(() =>
      opened.route("**/*", (route) => Effect.runPromiseWith(services)(answered(stock, route))),
    );
    yield* Effect.promise(() => opened.goto(ORIGIN));
    return opened;
  });

import { decodedPath } from "@r_masseater/plover-model/app-definition";
import type { AppGraphOf } from "@r_masseater/plover-model/app-graph";
import type { Path as BasePath } from "@r_masseater/plover-model/framework-paths";
import { LIVE_MARKER } from "@r_masseater/plover-ui/live-marker";
import { Effect, String as Str, pipe } from "effect";
import type { Browser, BrowserContext, Page } from "playwright-core";

import type { Scenario } from "./seeded-runtime.ts";

/** @internal */
export type Scheme = AppGraphOf["apps"][number]["colorSchemes"][number];

/**
 * @hime5 plover.harness.browse-screen.screen
 * @internal
 */
export interface Screen {
  readonly path: string;
  readonly lang: string;
}

/** @hime5 plover.harness.browse-screen.narrowest */
const NARROWEST = { width: 320, height: 720 };

/** @hime5 plover.harness.browse-screen.wait */
interface Wait {
  readonly until: (page: Page) => Promise<unknown>;
  readonly problem: string;
}

/**
 * @hime5 plover.harness.browse-screen.live-wait
 * @internal
 */
export const LIVE_WAIT: Wait = {
  until: (page) => page.waitForSelector(`html[${LIVE_MARKER}]`, { state: "attached" }),
  problem: "never finished hydrating",
};

/** @hime5 plover.harness.browse-screen.busy-wait */
const BUSY_WAIT: Wait = {
  until: (page) => page.waitForSelector('[aria-busy="true"]', { state: "detached" }),
  problem: "still shows aria-busy",
};

/** @internal */
export const waited =
  (wait: Wait) =>
  (page: Page): Effect.Effect<void, string> =>
    Effect.tryPromise({
      try: () => wait.until(page),
      catch: () => wait.problem,
    }).pipe(Effect.asVoid);

/** @internal */
export const done = (page: Page): Effect.Effect<void, string> =>
  waited(LIVE_WAIT)(page).pipe(Effect.andThen(waited(BUSY_WAIT)(page)));

/**
 * @hime5 plover.harness.browse-screen.place
 * @internal
 */
export type Place = Readonly<{ origin: URL; base: BasePath }>;

/** @internal */
export const urlOf = (site: URL, { path, lang }: Screen): string => {
  const url = new URL(pipe(path, Str.slice("/".length)), site);
  url.searchParams.set("lang", lang);
  return url.href;
};

/** @internal */
export const opened = (
  context: BrowserContext,
): Effect.Effect<Readonly<{ page: Page; errors: string[] }>> =>
  Effect.promise(() => context.newPage()).pipe(
    Effect.map((page) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => {
        errors.push(error.message);
      });
      return { page, errors };
    }),
  );

/**
 * @hime5 plover.harness.browse-screen.run
 * @internal
 */
export type Run = Place & Readonly<{ scenario: Scenario }>;

/** @internal */
export const contextFor = Effect.fnUntraced(function* contextFor(
  browser: Browser,
  { scenario }: Run,
  scheme: Scheme,
): Effect.fn.Return<BrowserContext> {
  const made = yield* Effect.promise(() =>
    browser.newContext({
      colorScheme: scheme,
      viewport: NARROWEST,
      timezoneId: scenario.timeZone,
    }),
  );
  yield* Effect.promise(() => made.clock.install({ time: scenario.instant }));
  yield* Effect.promise(() => made.clock.resume());
  return made;
});

/** @internal */
export const isAmong =
  (pages: ReadonlySet<string>) =>
  (path: string): boolean =>
    pages.has(decodedPath(path));

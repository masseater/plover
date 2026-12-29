import { Effect } from "effect";
import type { Scope } from "effect";
import type { Browser } from "playwright-core";

import { ActFailure } from "./act-failure.ts";

const missing = (cause: unknown): ActFailure =>
  ActFailure.make({ message: `Playwright could not open Google Chrome: ${String(cause)}` });

/** @internal */
export const openedBrowser: Effect.Effect<Browser, ActFailure, Scope.Scope> = Effect.acquireRelease(
  Effect.tryPromise({ try: () => import("playwright-core"), catch: missing }).pipe(
    Effect.flatMap(({ chromium }) =>
      Effect.tryPromise({ try: () => chromium.launch({ channel: "chrome" }), catch: missing }),
    ),
  ),
  (browser) => Effect.promise(() => browser.close()),
);

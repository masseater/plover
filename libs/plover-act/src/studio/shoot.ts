import { Array as Arr, Effect } from "effect";
import type { Browser } from "playwright-core";

import type { Billing, Call } from "#/billing/index.ts";
import type { ActFailure } from "#/open-browser/index.ts";
import type { Take } from "#/take/index.ts";

import { ask, pageAt, playbillIn, reopened } from "./door.ts";
import type { Stock } from "./door.ts";
import { stepsOf } from "./pace.ts";
import { enoughSizes, houseFor } from "./screens.ts";
import type { Sighting, Size } from "./screens.ts";

/** @hime5 plover.plover-act.studio.shoot.together */
const TOGETHER = 4;

/** @hime5 plover.plover-act.studio.shoot.first-screen */
const FIRST_SCREEN = { width: 1280, height: 800, scheme: "light" } as const;

/** @internal */
export const sizesFor = (
  browser: Browser,
  stock: Stock,
  { stage }: Billing,
): Effect.Effect<readonly Size[], ActFailure> =>
  Effect.gen(function* sizes() {
    const house = houseFor(stage);
    const page = yield* pageAt(browser, stock)(FIRST_SCREEN);
    const sightingAt = (size: Size): Effect.Effect<Sighting, ActFailure> => {
      const [width, height] = size;
      return Effect.promise(() => page.setViewportSize({ width, height })).pipe(
        Effect.andThen(ask("conditions")(page)),
        Effect.map((holds) => ({ size, holds })),
      );
    };
    const learned = yield* Effect.forEach(house.learned, sightingAt, { concurrency: 1 });
    const spare = yield* Effect.forEach(house.spare, sightingAt, { concurrency: 1 });
    return enoughSizes(learned, spare);
  }).pipe(Effect.scoped);

/** @internal */
export const billed = (browser: Browser, stock: Stock): ReturnType<typeof playbillIn> =>
  pageAt(browser, stock)(FIRST_SCREEN).pipe(Effect.flatMap(playbillIn), Effect.scoped);

/** @internal */
export const takesOf =
  (browser: Browser, stock: Stock, sizes: readonly Size[]) =>
  ({ clock }: Billing, call: Call): Effect.Effect<readonly Take[], ActFailure> => {
    const steps = stepsOf(clock);
    const takenOn = (shared: readonly Size[]): Effect.Effect<readonly Take[], ActFailure> =>
      pageAt(
        browser,
        stock,
      )(FIRST_SCREEN).pipe(
        Effect.flatMap((page) =>
          Effect.forEach(
            shared,
            (size) => reopened(page, size).pipe(Effect.andThen(ask("record")(page, call, steps))),
            { concurrency: 1 },
          ),
        ),
        Effect.scoped,
      );
    return Effect.forEach(Arr.chunksOf(sizes, Math.ceil(sizes.length / TOGETHER)), takenOn, {
      concurrency: "unbounded",
    }).pipe(Effect.map(Arr.flatten));
  };

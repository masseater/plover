import type { BakedAct } from "@r_masseater/plover-ui/act";
import { Array as Arr, Effect, Record as Rec, pipe } from "effect";

import type { Billing } from "#/billing/index.ts";
import type { ActFailure } from "#/open-browser/index.ts";
import type { Problem } from "#/take/index.ts";

import { billed, sizesFor } from "./shoot.ts";
import { versionOf } from "./version.ts";
import type { Baking } from "./version.ts";

/** @hime5 plover.plover-act.studio.bake.side-by-side */
const SIDE_BY_SIDE = 2;

/**
 * @hime5 plover.plover-act.studio.bake.baked
 * @internal
 */
export interface Baked {
  readonly name: string;
  readonly act: BakedAct;
  readonly css: readonly string[];
  readonly problems: readonly Problem[];
}

/**
 * @hime5 plover.plover-act.studio.bake.batch
 * @internal
 */
export interface Batch {
  readonly baked: readonly Baked[];
  readonly billings: readonly Billing[];
  readonly strangers: readonly string[];
}

const bakedOf =
  (baking: Baking) =>
  (billing: Billing): Effect.Effect<Baked, ActFailure> => {
    const { name, clock, stage, still, tellings } = billing;
    const same = pipe(
      tellings,
      Arr.groupBy(({ markup }) => markup),
      Rec.values,
    );
    return sizesFor(baking.browser, baking.stock, billing).pipe(
      Effect.flatMap((sizes) =>
        Effect.forEach(same, versionOf(baking, sizes, billing), { concurrency: 1 }),
      ),
      Effect.map((versions) => {
        const scores = pipe(
          versions,
          Arr.flatMap(({ locales, score }) =>
            pipe(
              locales,
              Arr.map((locale) => [locale, score] as const),
            ),
          ),
        );
        return {
          name,
          act: {
            kind: "baked",
            clock,
            stage,
            still,
            images: {},
            scores: Rec.fromEntries(scores),
          },
          css: pipe(
            versions,
            Arr.flatMap(({ css }) => css),
          ),
          problems: pipe(
            versions,
            Arr.flatMap(({ problems }) => problems),
          ),
        };
      }),
    );
  };

/** @internal */
export const bake = (baking: Baking): Effect.Effect<Batch, ActFailure> =>
  Effect.gen(function* batch() {
    const { browser, stock } = baking;
    const { billings, strangers } = yield* billed(browser, stock);
    const baked = yield* Effect.forEach(billings, bakedOf(baking), {
      concurrency: SIDE_BY_SIDE,
    });
    return { baked, billings, strangers };
  });

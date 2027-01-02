import { MODES } from "@r_masseater/plover-theme/define-theme";
import { Array as Arr, Effect, Number as Num, Option, Order, pipe } from "effect";

import { PLACE_STEP, SINGLE_UNIT, indices } from "#/arithmetic/index.ts";
import type { ActFailure } from "#/open-browser/index.ts";
import type { Problem } from "#/take/index.ts";

import { ask } from "./door.ts";
import { stepsOf } from "./pace.ts";
import { sizeText } from "./screens.ts";
import type { Size } from "./screens.ts";
import { houseOf, rehearsedAt, shot, shownAt } from "./stand.ts";
import type { Staging } from "./stand.ts";

/** @hime5 plover.plover-act.studio.faithful.looks */
const LOOKS = 12;

/** @hime5 plover.plover-act.studio.faithful.widest-gap */
const WIDEST_GAP = 0.5;

/** @hime5 plover.plover-act.studio.faithful.gap */
interface PartGap {
  readonly part: string;
  readonly percent: number;
}

/** @internal */
export const gapsAt = (
  staging: Staging,
): ((size: Size) => Effect.Effect<readonly PartGap[], ActFailure>) =>
  Effect.fnUntraced(function* gaps([width, height]: Size) {
    const screen = { width, height, scheme: Arr.headNonEmpty(MODES) };
    const first = yield* rehearsedAt(staging)(screen);
    const second = yield* shownAt(staging)(screen);
    const steps = stepsOf(staging.act.clock);
    const gapAt = Effect.fnUntraced(function* gap(
      look: number,
    ): Effect.fn.Return<PartGap, ActFailure> {
      const part = Math.round((look / LOOKS) * steps) / steps;
      yield* ask("seek")(first, part);
      yield* ask("seek")(second, part);
      const [written, baked] = yield* Effect.all([shot(first), shot(second)], {
        concurrency: "unbounded",
      });
      const { percent, left, top } = yield* ask("compare")(second, written, baked);
      return { percent, part: yield* ask("partNear")(first, left, top) };
    });
    return yield* Effect.forEach(indices(LOOKS + PLACE_STEP), gapAt, { concurrency: 1 });
  }, Effect.scoped);

/** @internal */
export const faithfulProblems = (staging: Staging): Effect.Effect<readonly Problem[], ActFailure> =>
  Effect.forEach(
    houseOf(staging).unseen,
    (size) =>
      gapsAt(staging)(size).pipe(
        Effect.map((gaps) =>
          pipe(
            Arr.sortWith(gaps, ({ percent }) => -percent, Order.Number),
            Arr.head,
            Option.filter(({ percent }) => percent > WIDEST_GAP),
            Option.map(({ part, percent }) => ({
              part,
              what: `differs from the written act on ${Num.round(percent, SINGLE_UNIT)}% of the screen at ${sizeText(size)}`,
            })),
            Option.toArray,
          ),
        ),
      ),
    { concurrency: "unbounded" },
  ).pipe(Effect.map(Arr.flatten));

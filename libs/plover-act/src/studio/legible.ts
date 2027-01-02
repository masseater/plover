import { MODES } from "@r_masseater/plover-theme/define-theme";
import { Array as Arr, Effect, Number as Num, Option, Order, Record as Rec, pipe } from "effect";
import type { Page } from "playwright-core";

import {
  BOTH_SIDES,
  FULL_SHARE,
  MIDWAY,
  PERCENT,
  PLACE_STEP,
  SINGLE_UNIT,
  at,
  indices,
} from "#/arithmetic/index.ts";
import type { ActFailure } from "#/open-browser/index.ts";
import type { WordsShown } from "#/replay/index.ts";
import type { Problem } from "#/take/index.ts";

import { ask } from "./door.ts";
import type { Screen } from "./door.ts";
import { houseOf, shot, shownAt } from "./stand.ts";
import type { Staging } from "./stand.ts";

/** @hime5 plover.plover-act.studio.legible.looks */
const LOOKS = 24;

/** @hime5 plover.plover-act.studio.legible.inside */
const INSIDE = 0.97;

/** @hime5 plover.plover-act.studio.legible.needed */
const NEEDED = { large: 3, small: 4.5 };

const screensOf = (staging: Staging): readonly Screen[] =>
  pipe(
    houseOf(staging).read,
    Arr.flatMap(([width, height]) =>
      pipe(
        MODES,
        Arr.map((scheme) => ({ width, height, scheme })),
      ),
    ),
  );

/** @hime5 plover.plover-act.studio.legible.glimpse */
interface Glimpse extends WordsShown {
  readonly ratio: number;
}

const glimpsesAt = (
  page: Page,
): ((part: number) => Effect.Effect<readonly Glimpse[], ActFailure>) =>
  Effect.fnUntraced(function* glimpses(
    part: number,
  ): Effect.fn.Return<readonly Glimpse[], ActFailure> {
    yield* ask("seek")(page, part);
    const words = yield* ask("words")(page);
    if (Arr.isReadonlyArrayEmpty(words)) {
      return [];
    }
    const shown = yield* shot(page);
    yield* ask("hide")(page, true);
    const hidden = yield* shot(page);
    yield* ask("hide")(page, false);
    const ratios = yield* ask("contrast")(page, shown, hidden, words);
    return pipe(
      words,
      Arr.map((word, order) => ({ ...word, ratio: at(ratios, order) })),
    );
  });

const middleOf = (values: readonly number[]): number => {
  const sorted = Arr.sort(values, Order.Number);
  return at(sorted, Math.floor(sorted.length * MIDWAY));
};

const needOf = ({ large }: WordsShown): number => {
  if (large) {
    return NEEDED.large;
  }
  return NEEDED.small;
};

const mostly = (some: readonly unknown[], all: readonly unknown[]): boolean =>
  some.length * BOTH_SIDES > all.length;

const outsideProblem = (glimpses: readonly Glimpse[], where: string): Option.Option<string> => {
  const outside = pipe(
    glimpses,
    Arr.filter(({ inside }) => inside <= INSIDE),
    Arr.map(({ inside }) => FULL_SHARE - inside),
  );
  return pipe(
    Math.round(middleOf(outside) * PERCENT),
    Option.liftPredicate(() => mostly(outside, glimpses)),
    Option.map((share) => `is ${share}% outside the screen at ${where}`),
  );
};

const faintProblem = (glimpses: readonly Glimpse[], where: string): Option.Option<string> => {
  const inside = pipe(
    glimpses,
    Arr.filter((glimpse) => glimpse.inside > INSIDE),
  );
  const faint = pipe(
    inside,
    Arr.filter((glimpse) => glimpse.ratio < needOf(glimpse)),
  );
  return pipe(
    Arr.head(faint),
    Option.filter(() => mostly(faint, inside)),
    Option.map((first) => {
      const ratio = middleOf(
        pipe(
          faint,
          Arr.map((glimpse) => glimpse.ratio),
        ),
      );
      const reached = Num.round(ratio, SINGLE_UNIT);
      return `reaches a contrast of ${reached}:1 at ${where}, and needs ${needOf(first)}:1`;
    }),
  );
};

const problemsAt = (
  staging: Staging,
): ((screen: Screen) => Effect.Effect<readonly Problem[], ActFailure>) =>
  Effect.fnUntraced(function* problems(screen: Screen) {
    const page = yield* shownAt(staging)(screen);
    const parts = pipe(
      indices(LOOKS - PLACE_STEP),
      Arr.map((look) => (look + PLACE_STEP) / LOOKS),
    );
    const glimpses = yield* Effect.forEach(parts, glimpsesAt(page), { concurrency: 1 });
    const where = `${screen.width}x${screen.height} in ${screen.scheme}`;
    const byWords = pipe(
      Arr.flatten(glimpses),
      Arr.groupBy(({ order }) => String(order)),
    );
    return pipe(
      Rec.values(byWords),
      Arr.flatMap((seen) => {
        const [{ text }] = seen;
        return pipe(
          outsideProblem(seen, where),
          Option.orElse(() => faintProblem(seen, where)),
          Option.map((what) => ({ part: `"${text}"`, what })),
          Option.toArray,
        );
      }),
    );
  }, Effect.scoped);

/** @internal */
export const legibleProblems = (staging: Staging): Effect.Effect<readonly Problem[], ActFailure> =>
  Effect.forEach(screensOf(staging), problemsAt(staging), { concurrency: "unbounded" }).pipe(
    Effect.map(Arr.flatten),
  );

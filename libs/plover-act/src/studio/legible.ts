import { MODES } from "@r_masseater/plover-theme/define-theme";
import { Array as Arr, Effect, Number as Num, Option, Order, Record as Rec, pipe } from "effect";
import type { Page } from "playwright-core";

import { HALF, ONE, PAIR, PERCENT, at, indices } from "#/arithmetic/index.ts";
import type { ActFailure } from "#/open-browser/index.ts";
import type { WordsShown } from "#/replay/index.ts";
import type { Problem } from "#/take/index.ts";

import { ask } from "./door.ts";
import type { Screen } from "./door.ts";
import { shot, shownAt } from "./stand.ts";
import type { Staging } from "./stand.ts";

/** @hime5 plover.plover-act.studio.legible.looks */
const LOOKS = 24;

/** @hime5 plover.plover-act.studio.legible.inside */
const INSIDE = 0.97;

/** @hime5 plover.plover-act.studio.legible.needed */
const NEEDED = { large: 3, small: 4.5 };

/** @hime5 plover.plover-act.studio.legible.sizes */
const SIZES = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
];

const SCREENS: readonly Screen[] = pipe(
  SIZES,
  Arr.flatMap((size) =>
    pipe(
      MODES,
      Arr.map((scheme) => ({ ...size, scheme })),
    ),
  ),
);

/** @hime5 plover.plover-act.studio.legible.glimpse */
interface Glimpse extends WordsShown {
  readonly ratio: number;
}

const glimpsesAt =
  (page: Page) =>
  (part: number): Effect.Effect<readonly Glimpse[], ActFailure> =>
    Effect.gen(function* glimpses() {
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
  return at(sorted, Math.floor(sorted.length * HALF));
};

const needOf = ({ large }: WordsShown): number => {
  if (large) {
    return NEEDED.large;
  }
  return NEEDED.small;
};

const mostly = (some: readonly unknown[], all: readonly unknown[]): boolean =>
  some.length * PAIR > all.length;

const outsideProblem = (glimpses: readonly Glimpse[], where: string): Option.Option<string> => {
  const outside = pipe(
    glimpses,
    Arr.filter(({ inside }) => inside <= INSIDE),
    Arr.map(({ inside }) => ONE - inside),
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
      const reached = Num.round(ratio, ONE);
      return `reaches a contrast of ${reached}:1 at ${where}, and needs ${needOf(first)}:1`;
    }),
  );
};

const problemsAt =
  (staging: Staging) =>
  (screen: Screen): Effect.Effect<readonly Problem[], ActFailure> =>
    Effect.gen(function* problems() {
      const page = yield* shownAt(staging)(screen);
      const parts = pipe(
        indices(LOOKS - ONE),
        Arr.map((look) => (look + ONE) / LOOKS),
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
    }).pipe(Effect.scoped);

/** @internal */
export const legibleProblems = (staging: Staging): Effect.Effect<readonly Problem[], ActFailure> =>
  Effect.forEach(SCREENS, problemsAt(staging), { concurrency: SCREENS.length }).pipe(
    Effect.map(Arr.flatten),
  );

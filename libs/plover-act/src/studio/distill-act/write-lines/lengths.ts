import { Array as Arr, Option, pipe } from "effect";

import { NO_REMAINDER, ONLY_ENTRY, PARITY, PERCENT, numberIn } from "#/arithmetic/index.ts";
import { fit } from "#/studio/distill-act/fit-terms/index.ts";
import type { Bases } from "#/studio/distill-act/fit-terms/index.ts";
import { column, screenBases, sizeOfText } from "#/studio/distill-act/plan-act/index.ts";
import type { View } from "#/studio/distill-act/plan-act/index.ts";
import { piecesOf } from "#/swapped/index.ts";

/** @hime5 plover.plover-act.lengths.pixels */
const PIXELS = /-?[\d.]+px/gu;

/** @hime5 plover.plover-act.lengths.length-options */
interface LengthOptions {
  readonly tolerance: number;
  readonly lift: number;
}

/** @hime5 plover.plover-act.lengths.plain-length */
const PLAIN_LENGTH: LengthOptions = { tolerance: 0.3, lift: 0 };

/**
 * @hime5 plover.plover-act.lengths.snapped-length
 * @internal
 */
export const SNAPPED_LENGTH: LengthOptions = { tolerance: 0.7, lift: 0.5 };

const basesOf = (views: readonly View[]): Bases => ({
  ...screenBases(views),
  em: column(views, sizeOfText),
  low: column(views, ({ width, height }) => Math.min(width, height) / PERCENT),
});

const isSame = (texts: readonly string[]): boolean => Arr.dedupe(texts).length <= ONLY_ENTRY;

const columnsOf = (texts: readonly string[]): Option.Option<readonly (readonly string[])[]> => {
  const cut = pipe(
    texts,
    Arr.map((text) =>
      pipe(
        piecesOf(PIXELS)(text),
        Arr.map((piece) => piece.text),
      ),
    ),
  );
  const [first = []] = cut;
  const aligned = pipe(
    cut,
    Arr.every(({ length }) => length === first.length),
  );
  return pipe(
    Option.liftPredicate(first, () => aligned),
    Option.map(
      Arr.map((_text, order) =>
        pipe(
          cut,
          Arr.map((row) => row[order] ?? ""),
        ),
      ),
    ),
  );
};

/** @internal */
export const lengthsText = (
  views: readonly View[],
  texts: readonly string[],
  { tolerance, lift }: LengthOptions = PLAIN_LENGTH,
): Option.Option<string> => {
  const [first = ""] = texts;
  if (isSame(texts)) {
    return Option.some(first);
  }
  const written = (pieces: readonly string[], order: number): Option.Option<string> => {
    if (isSame(pieces)) {
      return Arr.head(pieces);
    }
    if (order % PARITY === NO_REMAINDER) {
      return Option.none();
    }
    const values = pipe(
      pieces,
      Arr.map((text) => numberIn(text) + lift),
    );
    return fit({ values, bases: basesOf(views), tolerance });
  };
  return pipe(
    columnsOf(texts),
    Option.flatMap((columns) => Option.all(pipe(columns, Arr.map(written)))),
    Option.map(Arr.join("")),
  );
};

import { Array as Arr, Number as Num, Option, Schema, pipe } from "effect";

import { held, snapped } from "#/motion/index.ts";
import { HUNDRED, ONE, TWO, ZERO } from "#/numbers.ts";

/**
 * @hime5 dorvelin.resizable.panel
 * @stability experimental
 */
export const ResizablePanel = Schema.Struct({
  value: Schema.String,
  label: Schema.optional(Schema.String),
  min: Schema.optional(Schema.Finite),
  max: Schema.optional(Schema.Finite),
  collapsible: Schema.optional(Schema.Boolean),
  collapsedSize: Schema.optional(Schema.Finite),
});

/** @internal */
export type Panel = typeof ResizablePanel.Type;

/**
 * @hime5 dorvelin.resizable.sizes
 * @internal
 */
export type Sizes = readonly number[];

/** @hime5 dorvelin.resizable.finest */
const FINEST = 0.001;

const minOf = ({ min = ZERO }: Panel): number => min;

const maxOf = ({ max = HUNDRED }: Panel): number => max;

const foldedOf = ({ collapsedSize = ZERO }: Panel): number => collapsedSize;

const sizeAt = (sizes: Sizes, index: number): number =>
  pipe(
    Arr.get(sizes, index),
    Option.getOrElse(() => ZERO),
  );

/** @internal */
export const isFolded = (panel: Panel, size: number): boolean =>
  panel.collapsible === true && size < minOf(panel) && size <= foldedOf(panel);

const shrunk = (panel: Panel, size: number, wanted: number): number => {
  const floor = minOf(panel);
  const folded = foldedOf(panel);
  if (panel.collapsible === true && size - wanted < (floor + folded) / TWO) {
    return folded;
  }
  return pipe(size - wanted, Num.clamp({ minimum: Math.min(size, floor), maximum: size }));
};

const grown = (panel: Panel, size: number, wanted: number): number => {
  if (!isFolded(panel, size)) {
    return Math.min(maxOf(panel), size + wanted);
  }
  if (size + wanted < (minOf(panel) + foldedOf(panel)) / TWO) {
    return size;
  }
  return pipe(size + wanted, (next) => held(next, minOf(panel), maxOf(panel)));
};

/** @hime5 dorvelin.resizable.split */
interface Split {
  readonly growing: number;
  readonly shrinking: readonly number[];
}

const splitAt = (count: number, handle: number, by: number): Split => {
  if (by > ZERO) {
    return { growing: handle, shrinking: Arr.range(handle + ONE, count - ONE) };
  }
  return { growing: handle + ONE, shrinking: pipe(Arr.range(ZERO, handle), Arr.reverse) };
};

/** @internal */
export const resized = (
  panels: readonly Panel[],
  sizes: Sizes,
  { handle, by }: Readonly<{ handle: number; by: number }>,
): Sizes => {
  const { growing, shrinking } = splitAt(Arr.length(panels), handle, by);
  const wanted = pipe(
    Arr.get(panels, growing),
    Option.map(
      (panel) => grown(panel, sizeAt(sizes, growing), Math.abs(by)) - sizeAt(sizes, growing),
    ),
    Option.getOrElse(() => ZERO),
  );
  const [left, taken] = Arr.mapAccum(shrinking, wanted, (rest, index) => {
    const size = sizeAt(sizes, index);
    const next = pipe(
      Arr.get(panels, index),
      Option.map((panel) => shrunk(panel, size, rest)),
      Option.getOrElse(() => size),
    );
    return [rest - (size - next), { index, next }];
  });
  const grownTo = sizeAt(sizes, growing) + wanted - left;
  const byIndex = new Map([
    ...pipe(
      taken,
      Arr.map(({ index, next }): readonly [number, number] => [index, next]),
    ),
    [growing, grownTo],
  ]);
  return pipe(
    sizes,
    Arr.map((size, index) => snapped(byIndex.get(index) ?? size, FINEST)),
  );
};

/** @internal */
export const handleRange = (
  panels: readonly Panel[],
  sizes: Sizes,
  handle: number,
): { readonly now: number; readonly min: number; readonly max: number } => ({
  now: Math.round(sizeAt(sizes, handle)),
  min: Math.round(sizeAt(resized(panels, sizes, { handle, by: -HUNDRED }), handle)),
  max: Math.round(sizeAt(resized(panels, sizes, { handle, by: HUNDRED }), handle)),
});

/** @internal */
export const foldToggled = (
  panels: readonly Panel[],
  sizes: Sizes,
  { value, before }: Readonly<{ value: string; before: Sizes }>,
): Option.Option<Sizes> =>
  pipe(
    panels,
    Arr.findFirstIndex((panel) => panel.value === value && panel.collapsible === true),
    Option.flatMap((index) =>
      pipe(
        Arr.get(panels, index),
        Option.map((panel) => {
          const size = sizeAt(sizes, index);
          const isLast = index === Arr.length(panels) - ONE;
          const handle = index - Number(isLast);
          const largest = Math.max(minOf(panel), sizeAt(before, index));
          const target = pipe(
            Option.some(largest),
            Option.filter(() => isFolded(panel, size)),
            Option.getOrElse(() => foldedOf(panel)),
          );
          const by = target - size;
          return resized(panels, sizes, { handle, by: by * (ONE - TWO * Number(isLast)) });
        }),
      ),
    ),
  );

/** @internal */
export const areSizes = (panels: readonly Panel[], sizes: Sizes): boolean =>
  Arr.length(panels) === Arr.length(sizes) &&
  pipe(
    panels,
    Arr.every((panel, index) => {
      const size = sizeAt(sizes, index);
      return (
        isFolded(panel, size) ||
        pipe(size, Num.between({ minimum: minOf(panel), maximum: maxOf(panel) }))
      );
    }),
  ) &&
  Math.abs(Num.sumAll(sizes) - HUNDRED) < ONE;

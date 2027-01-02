import { Array as Arr, Number as Num, Option, Schema, pipe } from "effect";

import { held, snapped } from "#/motion/index.ts";
import {
  HALVES,
  LOWEST_ALLOWED,
  NO_AMOUNT,
  ONLY_ENTRY,
  ORIGIN,
  PAIR_SIZE,
  PERCENT_SCALE,
  PLACE_STEP,
  START_INDEX,
} from "#/numbers.ts";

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

const minOf = ({ min = LOWEST_ALLOWED }: Panel): number => min;

const maxOf = ({ max = PERCENT_SCALE }: Panel): number => max;

const foldedOf = ({ collapsedSize = NO_AMOUNT }: Panel): number => collapsedSize;

const sizeAt = (sizes: Sizes, index: number): number =>
  pipe(
    Arr.get(sizes, index),
    Option.getOrElse(() => NO_AMOUNT),
  );

/** @internal */
export const isFolded = (panel: Panel, size: number): boolean =>
  panel.collapsible === true && size < foldedOf(panel) + FINEST;

const shrunk = (
  panel: Panel,
  size: number,
  { wanted, room }: Readonly<{ wanted: number; room: number }>,
): number => {
  const floor = minOf(panel);
  const folded = foldedOf(panel);
  const folds = size - wanted < (floor + folded) / HALVES;
  if (panel.collapsible === true && folds && size - folded < room + FINEST) {
    return folded;
  }
  return pipe(size - wanted, Num.clamp({ minimum: Math.min(size, floor), maximum: size }));
};

const grown = (panel: Panel, size: number, wanted: number): number => {
  if (!isFolded(panel, size)) {
    return Math.min(maxOf(panel), size + wanted);
  }
  if (size + wanted < (minOf(panel) + foldedOf(panel)) / HALVES) {
    return size;
  }
  return pipe(size + wanted, (next) => held(next, minOf(panel), maxOf(panel)));
};

/** @hime5 dorvelin.resizable.growth */
interface Growth {
  readonly wanted: number;
  readonly spare: number;
  readonly least: number;
}

const leastOf = (panel: Panel, size: number): number => {
  if (isFolded(panel, size)) {
    return minOf(panel) - size;
  }
  return NO_AMOUNT;
};

const growthOf = (panel: Panel, size: number, by: number): Growth => {
  const next = grown(panel, size, by);
  return { wanted: next - size, spare: maxOf(panel) - next, least: leastOf(panel, size) };
};

/** @hime5 dorvelin.resizable.split */
interface Split {
  readonly growing: number;
  readonly shrinking: readonly number[];
}

const splitAt = (count: number, handle: number, by: number): Split => {
  if (by > ORIGIN) {
    return { growing: handle, shrinking: Arr.range(handle + PLACE_STEP, count - PLACE_STEP) };
  }
  return {
    growing: handle + PLACE_STEP,
    shrinking: pipe(Arr.range(START_INDEX, handle), Arr.reverse),
  };
};

/** @internal */
export const resized = (
  panels: readonly Panel[],
  sizes: Sizes,
  { handle, by }: Readonly<{ handle: number; by: number }>,
): Sizes => {
  const { growing, shrinking } = splitAt(Arr.length(panels), handle, by);
  const growingSize = sizeAt(sizes, growing);
  const { wanted, spare, least } = pipe(
    Arr.get(panels, growing),
    Option.map((panel) => growthOf(panel, growingSize, Math.abs(by))),
    Option.getOrElse(() => ({ wanted: NO_AMOUNT, spare: NO_AMOUNT, least: NO_AMOUNT })),
  );
  const [left, taken] = Arr.mapAccum(shrinking, wanted, (rest, index) => {
    const size = sizeAt(sizes, index);
    const next = pipe(
      Arr.get(panels, index),
      Option.map((panel) => shrunk(panel, size, { wanted: rest, room: rest + spare })),
      Option.getOrElse(() => size),
    );
    return [rest - (size - next), { index, next }];
  });
  if (wanted - left < least - FINEST) {
    return sizes;
  }
  const byIndex = new Map([
    ...pipe(
      taken,
      Arr.map(({ index, next }): readonly [number, number] => [index, next]),
    ),
    [growing, growingSize + wanted + Math.min(spare, -left)],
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
  min: Math.round(sizeAt(resized(panels, sizes, { handle, by: -PERCENT_SCALE }), handle)),
  max: Math.round(sizeAt(resized(panels, sizes, { handle, by: PERCENT_SCALE }), handle)),
});

const isHandle = (panels: readonly Panel[], handle: number): boolean =>
  pipe(handle, Num.between({ minimum: LOWEST_ALLOWED, maximum: Arr.length(panels) - PAIR_SIZE }));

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
        Option.flatMap((panel) => {
          const size = sizeAt(sizes, index);
          const folded = isFolded(panel, size);
          const largest = Math.max(minOf(panel), sizeAt(before, index));
          const target = pipe(
            [largest, PERCENT_SCALE / Arr.length(panels)],
            Arr.findFirst((open) => open > size),
            Option.filter(() => folded),
            Option.getOrElse(() => foldedOf(panel)),
          );
          const by = target - size;
          return pipe(
            [
              { handle: index, by },
              { handle: index - PLACE_STEP, by: -by },
            ],
            Arr.filter(({ handle }) => isHandle(panels, handle)),
            Arr.map((pull) => resized(panels, sizes, pull)),
            Arr.findFirst((next) => isFolded(panel, sizeAt(next, index)) !== folded),
          );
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
        (isFolded(panel, size) && size > foldedOf(panel) - FINEST) ||
        pipe(size, Num.between({ minimum: minOf(panel), maximum: maxOf(panel) }))
      );
    }),
  ) &&
  Math.abs(Num.sumAll(sizes) - PERCENT_SCALE) < ONLY_ENTRY;

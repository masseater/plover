import { hexOf } from "@r_masseater/plover-theme/index.ts";
import { Array as Arr, Option, Order, Record as Rec, String as Str, pipe } from "effect";

import { NONE, ONE, PERCENT, at, indices, nice, numbersIn } from "./arithmetic.ts";
import { swapped } from "./swapped.ts";

/**
 * @hime5 plover.plover-act.paints.color
 * @internal
 */
export interface Color {
  readonly light: number;
  readonly green: number;
  readonly blue: number;
  readonly alpha: number;
}

/** @hime5 plover.plover-act.paints.oklab */
const OKLAB = /oklab\([^()]*\)/gu;

/**
 * @hime5 plover.plover-act.paints.channels
 * @internal
 */
export const CHANNELS = { light: 0, green: 1, blue: 2, alpha: 3 } as const;

/** @hime5 plover.plover-act.paints.limits */
const LIMITS = { clear: 0.002, solid: 0.998, same: 0.002 };

/** @internal */
export const colorOf = (text: string): Color => {
  const row = numbersIn(Str.replaceAll("none", "0")(text));
  return {
    light: at(row, CHANNELS.light),
    green: at(row, CHANNELS.green),
    blue: at(row, CHANNELS.blue),
    alpha: row[CHANNELS.alpha] ?? ONE,
  };
};

/** @hime5 plover.plover-act.paints.token */
interface Token {
  readonly name: string;
  readonly color: Color;
}

/** @hime5 plover.plover-act.paints.mix */
interface Mix {
  readonly text: string;
  readonly gap: number;
}

/**
 * @hime5 plover.plover-act.paints.palette
 * @internal
 */
export type Palette = readonly Token[];

/** @internal */
export const paletteOf = (markers: Readonly<Record<string, string>>): Palette =>
  pipe(
    Rec.toEntries(markers),
    Arr.map(([name, text]) => ({ name, color: colorOf(text) })),
  );

const gapOf = (one: Color, other: Color): number =>
  Math.hypot(one.light - other.light, one.green - other.green, one.blue - other.blue);

const mixedOf = (one: Color, other: Color, part: number): Color => ({
  light: one.light + (other.light - one.light) * part,
  green: one.green + (other.green - one.green) * part,
  blue: one.blue + (other.blue - one.blue) * part,
  alpha: ONE,
});

const partBetween = (one: Color, other: Color, color: Color): number => {
  const light = other.light - one.light;
  const green = other.green - one.green;
  const blue = other.blue - one.blue;
  const along =
    (color.light - one.light) * light +
    (color.green - one.green) * green +
    (color.blue - one.blue) * blue;
  return along / (light * light + green * green + blue * blue);
};

const closest = (mixes: readonly Mix[]): Option.Option<string> =>
  pipe(
    mixes,
    Arr.filter(({ gap }) => gap < LIMITS.same),
    Arr.sortWith(({ gap }) => gap, Order.Number),
    Arr.head,
    Option.map(({ text }) => text),
  );

const single = (palette: Palette, color: Color): Option.Option<string> =>
  closest(
    pipe(
      palette,
      Arr.map((token) => ({ text: `var(${token.name})`, gap: gapOf(token.color, color) })),
    ),
  );

const mixesWith = (palette: Palette, color: Color, order: number): readonly Mix[] =>
  pipe(
    Option.toArray(Arr.get(palette, order)),
    Arr.flatMap((one) =>
      pipe(
        palette,
        Arr.drop(order + ONE),
        Arr.map((other) => {
          const part = partBetween(one.color, other.color, color);
          return {
            text: `color-mix(in oklab, var(${one.name}), var(${other.name}) ${nice(part * PERCENT)}%)`,
            gap: gapOf(mixedOf(one.color, other.color, part), color),
            part,
          };
        }),
        Arr.filter(({ part }) => part > NONE && part < ONE),
      ),
    ),
  );

const pair = (palette: Palette, color: Color): Option.Option<string> =>
  closest(
    pipe(
      indices(palette.length),
      Arr.flatMap((order) => mixesWith(palette, color, order)),
    ),
  );

const faded = (text: string, alpha: number): string => {
  if (alpha > LIMITS.solid) {
    return text;
  }
  return `color-mix(in oklab, ${text} ${nice(alpha * PERCENT)}%, transparent)`;
};

/** @internal */
export const tokenFor =
  (palette: Palette) =>
  (color: Color): Option.Option<string> => {
    if (color.alpha < LIMITS.clear) {
      return Option.some("transparent");
    }
    return pipe(
      single(palette, color),
      Option.orElse(() => pair(palette, color)),
      Option.map((text) => faded(text, color.alpha)),
    );
  };

/** @internal */
export const foreignIn =
  (palette: Palette) =>
  (text: string): readonly string[] =>
    pipe(
      [...Str.matchAll(OKLAB)(text)],
      Arr.map(([found]) => found),
      Arr.filter((found) => Option.isNone(tokenFor(palette)(colorOf(found)))),
    );

/** @internal */
export const painted = (palette: Palette): ((text: string) => string) =>
  swapped(OKLAB, (found) => Option.getOrElse(tokenFor(palette)(colorOf(found)), () => found));

/** @internal */
export const masked: (text: string) => string = swapped(
  OKLAB,
  (found) => `rgb(0 0 0 / ${nice(colorOf(found).alpha)})`,
);

/** @internal */
export const isClear = (text: string): boolean => colorOf(text).alpha < LIMITS.clear;

/** @hime5 plover.plover-act.paints.half-turn */
const HALF_TURN = 180;

/** @internal */
export const hexText = (text: string): string => {
  const { light, green, blue } = colorOf(text);
  const hue = (Math.atan2(blue, green) * HALF_TURN) / Math.PI;
  return hexOf({ lightness: light, chroma: Math.hypot(green, blue), hue });
};

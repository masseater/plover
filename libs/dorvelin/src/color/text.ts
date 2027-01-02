import { Array as Arr, Option, Record as Rec, Schema, String as Str, pipe } from "effect";

import { FULL_SHARE, NO_AMOUNT, PERCENT_SCALE, SINGLE_UNIT } from "#/numbers.ts";

import { DIGIT_PAIR } from "./digit-pair.ts";
import { Gamut, fittedIn, p3ToRgb, rgbToP3 } from "./gamut.ts";
import { hslToRgb, oklchToWide, rgbToHsl, rgbToOklch, unit } from "./spaces.ts";
import type { Rgb } from "./spaces.ts";

/** @hime5 dorvelin.color.byte */
const BYTE = 255;

/** @hime5 dorvelin.color.hex-base */
const HEX_BASE = 16;

/** @hime5 dorvelin.color.short-hex */
const SHORT_HEX = /^#?[\da-f]{3,4}$/iu;

/** @hime5 dorvelin.color.long-hex */
const LONG_HEX = /^#?(?:[\da-f]{6}|[\da-f]{8})$/iu;

/** @hime5 dorvelin.color.function-text */
const FUNCTION =
  /^(?<name>rgb|hsl|oklch|color(?=\(\s*display-p3\s))a?\((?:\s*display-p3\s)?(?<body>[^)]*)\)$/iu;

/** @hime5 dorvelin.color.part-counts */
const PARTS = Rec.values({ solid: 3, clear: 4 });

/** @hime5 dorvelin.color.separators */
const SEPARATORS = /[\s,/]+/u;

const channel = (pair: string): number => Number.parseInt(pair, HEX_BASE) / BYTE;

const doubled = (digits: string): string =>
  pipe(
    Str.split(digits, ""),
    Arr.map((digit) => digit + digit),
    Arr.join(""),
  );

const longHex = (text: string): Option.Option<string> => {
  const digits = pipe(text, Str.replace("#", ""));
  if (SHORT_HEX.test(text)) {
    return Option.some(doubled(digits));
  }
  return Option.liftPredicate(digits, () => LONG_HEX.test(text));
};

const joined = (digits: readonly string[]): string => pipe(digits, Arr.join(""));

const pairsOf = (digits: string): readonly string[] =>
  pipe(Str.split(digits, ""), Arr.chunksOf(DIGIT_PAIR), Arr.map(joined));

const fromHex = (text: string): Option.Option<Rgb> =>
  pipe(
    longHex(text),
    Option.map(pairsOf),
    Option.map((pairs) => pipe(pairs, Arr.map(channel))),
    Option.map(([red = NO_AMOUNT, green = NO_AMOUNT, blue = NO_AMOUNT, alpha = FULL_SHARE]) => ({
      red,
      green,
      blue,
      alpha,
    })),
  );

/**
 * @hime5 dorvelin.color.format
 * @stability experimental
 */
export const ColorFormat = Schema.Enum({
  hex: "hex",
  rgb: "rgb",
  hsl: "hsl",
  oklch: "oklch",
  p3: "p3",
} as const);

/** @hime5 dorvelin.color.units */
const UNITS = /%|deg$/u;

const amountIn = (text: string): number => Number(pipe(text, Str.replace(UNITS, "")));

const scaled = (text: string, whole: number): number => {
  if (Str.endsWith("%")(text)) {
    return amountIn(text) / PERCENT_SCALE;
  }
  return amountIn(text) / whole;
};

/** @hime5 dorvelin.color.full-chroma */
const FULL_CHROMA = 0.4;

const chromaOf = (text: string): number => {
  if (Str.endsWith("%")(text)) {
    return scaled(text, SINGLE_UNIT) * FULL_CHROMA;
  }
  return amountIn(text);
};

const made = (name: string, parts: readonly string[]): Rgb => {
  const [first = "", second = "", third = "", fourth = "1"] = parts;
  const alpha = unit(scaled(fourth, SINGLE_UNIT));
  if (name === ColorFormat.enums.rgb) {
    return {
      red: unit(scaled(first, BYTE)),
      green: unit(scaled(second, BYTE)),
      blue: unit(scaled(third, BYTE)),
      alpha,
    };
  }
  if (name === ColorFormat.enums.hsl) {
    return hslToRgb({
      hue: amountIn(first),
      saturation: unit(scaled(second, PERCENT_SCALE)),
      lightness: unit(scaled(third, PERCENT_SCALE)),
      alpha,
    });
  }
  if (name === "color") {
    return p3ToRgb({
      red: unit(scaled(first, SINGLE_UNIT)),
      green: unit(scaled(second, SINGLE_UNIT)),
      blue: unit(scaled(third, SINGLE_UNIT)),
      alpha,
    });
  }
  const wide = oklchToWide({
    lightness: unit(scaled(first, SINGLE_UNIT)),
    chroma: chromaOf(second),
    hue: amountIn(third),
    alpha,
  });
  return fittedIn(wide, Gamut.enums.p3);
};

const isWhole = ({ red, green, blue, alpha }: Rgb): boolean =>
  pipe(
    [red, green, blue, alpha],
    Arr.every((value) => Number.isFinite(value)),
  );

const fromFunction = (text: string): Option.Option<Rgb> =>
  pipe(
    Option.fromNullishOr(FUNCTION.exec(text)),
    Option.map(([, name = "", body = ""]) => ({
      name: Str.toLowerCase(name),
      parts: pipe(Str.split(Str.trim(body), SEPARATORS), Arr.filter(Str.isNonEmpty)),
    })),
    Option.filter(({ parts }) => PARTS.includes(Arr.length(parts))),
    Option.map(({ name, parts }) => made(name, parts)),
    Option.filter(isWhole),
  );

/** @stability experimental */
export const parseColor = (text: string): Option.Option<Rgb> => {
  const trimmed = Str.trim(text);
  return pipe(
    fromHex(trimmed),
    Option.orElse(() => fromFunction(trimmed)),
  );
};

const pairOf = (value: number): string =>
  pipe(Math.round(unit(value) * BYTE).toString(HEX_BASE), Str.padStart(DIGIT_PAIR, "0"));

/** @stability experimental */
export const hexOf = ({ red, green, blue, alpha }: Rgb): string => {
  const solid = `#${pairOf(red)}${pairOf(green)}${pairOf(blue)}`;
  if (alpha >= FULL_SHARE) {
    return solid;
  }
  return `${solid}${pairOf(alpha)}`;
};

/** @hime5 dorvelin.color.digits */
const DIGITS = 3;

const short = (value: number, digits: number = DIGITS): string =>
  String(Number(value.toFixed(digits)));

const percent = (value: number): string => `${short(value * PERCENT_SCALE, SINGLE_UNIT)}%`;

/** @stability experimental */
export type Format = typeof ColorFormat.Type;

const called = (name: string, parts: readonly string[], alpha: number): string => {
  const body = pipe(parts, Arr.join(" "));
  if (alpha >= FULL_SHARE) {
    return `${name}(${body})`;
  }
  return `${name}(${body} / ${percent(alpha)})`;
};

/** @hime5 dorvelin.color.writers */
const WRITERS: Readonly<Record<Format, (color: Rgb) => string>> = {
  hex: hexOf,
  rgb: ({ red, green, blue, alpha }) => {
    const bytes = pipe(
      [red, green, blue],
      Arr.map((value) => String(Math.round(unit(value) * BYTE))),
    );
    return called(ColorFormat.enums.rgb, bytes, alpha);
  },
  hsl: (color) => {
    const { hue, saturation, lightness, alpha } = rgbToHsl(fittedIn(color, Gamut.enums.srgb));
    return called(
      ColorFormat.enums.hsl,
      [short(hue, SINGLE_UNIT), percent(saturation), percent(lightness)],
      alpha,
    );
  },
  oklch: (color) => {
    const { lightness, chroma, hue, alpha } = rgbToOklch(color);
    return called(
      ColorFormat.enums.oklch,
      [percent(lightness), short(chroma), short(hue, SINGLE_UNIT)],
      alpha,
    );
  },
  p3: (color) => {
    const { red, green, blue, alpha } = rgbToP3(color);
    const parts = pipe(
      [red, green, blue],
      Arr.map((value) => short(unit(value))),
    );
    return called("color", ["display-p3", ...parts], alpha);
  },
};

/** @stability experimental */
export const colorText = (color: Rgb, format: Format = ColorFormat.enums.hex): string =>
  WRITERS[format](color);

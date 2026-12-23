import { Array as Arr, Number as Num, Schema, pipe } from "effect";

import { ONE } from "#/numbers.ts";

import { dot, encoded, linear, unit } from "./spaces.ts";
import type { Rgb, Row } from "./spaces.ts";

/**
 * @hime5 dorvelin.color.gamut
 * @stability experimental
 */
export const Gamut = Schema.Enum({
  srgb: "srgb",
  p3: "p3",
} as const);

/** @stability experimental */
export type AnyGamut = typeof Gamut.Type;

/** @hime5 dorvelin.color.to-p3 */
const TO_P3 = {
  red: { first: 0.8224619687, second: 0.1775380313, third: 0 },
  green: { first: 0.0331941989, second: 0.9668058011, third: 0 },
  blue: { first: 0.0170826307, second: 0.0723974407, third: 0.9105199286 },
} as const;

/** @hime5 dorvelin.color.from-p3 */
const FROM_P3 = {
  red: { first: 1.2249401763, second: -0.2249401763, third: 0 },
  green: { first: -0.0420569547, second: 1.0420569547, third: 0 },
  blue: { first: -0.0196375546, second: -0.0786360456, third: 1.0982736001 },
} as const;

const through = (
  rows: Readonly<Record<"red" | "green" | "blue", Row>>,
  { red, green, blue, alpha }: Rgb,
): Rgb => {
  const light = { first: linear(red), second: linear(green), third: linear(blue) };
  return {
    red: encoded(dot(rows.red, light)),
    green: encoded(dot(rows.green, light)),
    blue: encoded(dot(rows.blue, light)),
    alpha,
  };
};

/** @stability experimental */
export const rgbToP3 = (color: Rgb): Rgb => through(TO_P3, color);

/** @stability experimental */
export const p3ToRgb = (color: Rgb): Rgb => through(FROM_P3, color);

const cut = ({ red, green, blue, alpha }: Rgb): Rgb => ({
  red: unit(red),
  green: unit(green),
  blue: unit(blue),
  alpha,
});

/** @stability experimental */
export const fittedIn = (color: Rgb, gamut: AnyGamut): Rgb => {
  if (gamut === Gamut.enums.srgb) {
    return cut(color);
  }
  return p3ToRgb(cut(rgbToP3(color)));
};

/** @hime5 dorvelin.color.slack */
const SLACK = 0.0005;

/** @stability experimental */
export const isInGamut = (color: Rgb, gamut: AnyGamut): boolean => {
  const { red, green, blue } = { srgb: color, p3: rgbToP3(color) }[gamut];
  return pipe(
    [red, green, blue],
    Arr.every(Num.between({ minimum: -SLACK, maximum: ONE + SLACK })),
  );
};

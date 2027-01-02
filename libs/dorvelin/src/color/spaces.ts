import { Schema } from "effect";

import { held } from "#/motion/index.ts";
import {
  BOTH_SIDES,
  FULL_SHARE,
  HALVES,
  LOWEST_ALLOWED,
  NO_AMOUNT,
  ORIGIN,
  PLACE_STEP,
  SINGLE_UNIT,
} from "#/numbers.ts";

/**
 * @hime5 dorvelin.color.rgb
 * @stability experimental
 */
export interface Rgb {
  readonly red: number;
  readonly green: number;
  readonly blue: number;
  readonly alpha: number;
}

/**
 * @hime5 dorvelin.color.hsv
 * @internal
 */
export const HsvSchema = Schema.Struct({
  hue: Schema.Finite,
  saturation: Schema.Finite,
  value: Schema.Finite,
  alpha: Schema.Finite,
});

/** @stability experimental */
export type Hsv = typeof HsvSchema.Type;

/**
 * @hime5 dorvelin.color.hsl
 * @stability experimental
 */
export interface Hsl {
  readonly hue: number;
  readonly saturation: number;
  readonly lightness: number;
  readonly alpha: number;
}

/** @hime5 dorvelin.color.oklab */
interface Oklab {
  readonly lightness: number;
  readonly greenRed: number;
  readonly blueYellow: number;
  readonly alpha: number;
}

/** @hime5 dorvelin.color.oklch */
const OklchFields = Schema.Struct({
  lightness: Schema.Finite,
  chroma: Schema.Finite,
  hue: Schema.Finite,
  alpha: Schema.Finite,
});

/** @stability experimental */
export const oklchSchema = (): typeof OklchFields => OklchFields;

/** @stability experimental */
export type Oklch = typeof OklchFields.Type;

/** @hime5 dorvelin.color.hue-turn */
const TURN = 360;

/** @hime5 dorvelin.color.hue-sixth */
const SIXTH = 60;

/** @hime5 dorvelin.color.sixths */
const SIXTHS = 6;

/** @hime5 dorvelin.color.green-sixths */
const GREEN = 2;

/** @hime5 dorvelin.color.blue-sixths */
const BLUE = 4;

/** @hime5 dorvelin.color.red-offset */
const RED_OFFSET = 5;

/** @hime5 dorvelin.color.green-offset */
const GREEN_OFFSET = 3;

/** @internal */
export const unit = (value: number): number => held(value, LOWEST_ALLOWED, FULL_SHARE);

const turned = (degrees: number): number => ((degrees % TURN) + TURN) % TURN;

const hueOf = ({ red, green, blue }: Rgb, spread: number): number => {
  const top = Math.max(red, green, blue);
  if (spread === ORIGIN) {
    return NO_AMOUNT;
  }
  if (top === red) {
    return turned(((green - blue) / spread) * SIXTH);
  }
  if (top === green) {
    return ((blue - red) / spread + GREEN) * SIXTH;
  }
  return ((red - green) / spread + BLUE) * SIXTH;
};

/** @stability experimental */
export const rgbToHsv = (color: Rgb): Hsv => {
  const top = Math.max(color.red, color.green, color.blue);
  const spread = top - Math.min(color.red, color.green, color.blue);
  const hue = hueOf(color, spread);
  if (top === ORIGIN) {
    return { hue, saturation: NO_AMOUNT, value: top, alpha: color.alpha };
  }
  return { hue, saturation: spread / top, value: top, alpha: color.alpha };
};

/** @stability experimental */
export const hsvToRgb = ({ hue, saturation, value, alpha }: Hsv): Rgb => {
  const channel = (offset: number): number => {
    const place = (offset + turned(hue) / SIXTH) % SIXTHS;
    const dip = Math.max(LOWEST_ALLOWED, Math.min(place, BLUE - place, FULL_SHARE));
    return value - value * saturation * dip;
  };
  return {
    red: channel(RED_OFFSET),
    green: channel(GREEN_OFFSET),
    blue: channel(SINGLE_UNIT),
    alpha,
  };
};

/** @stability experimental */
export const hsvToHsl = ({ hue, saturation, value, alpha }: Hsv): Hsl => {
  const lightness = value * (FULL_SHARE - saturation / HALVES);
  const room = Math.min(lightness, FULL_SHARE - lightness);
  if (room === ORIGIN) {
    return { hue, saturation: NO_AMOUNT, lightness, alpha };
  }
  return { hue, saturation: (value - lightness) / room, lightness, alpha };
};

/** @stability experimental */
export const hslToHsv = ({ hue, saturation, lightness, alpha }: Hsl): Hsv => {
  const value = lightness + saturation * Math.min(lightness, FULL_SHARE - lightness);
  if (value === ORIGIN) {
    return { hue, saturation: NO_AMOUNT, value, alpha };
  }
  return { hue, saturation: BOTH_SIDES * (FULL_SHARE - lightness / value), value, alpha };
};

/** @stability experimental */
export const rgbToHsl = (color: Rgb): Hsl => hsvToHsl(rgbToHsv(color));

/** @stability experimental */
export const hslToRgb = (color: Hsl): Rgb => hsvToRgb(hslToHsv(color));

/** @hime5 dorvelin.color.gamma */
const GAMMA = {
  knee: 0.04045,
  slope: 12.92,
  offset: 0.055,
  power: 2.4,
  linearKnee: 0.0031308,
} as const;

/** @internal */
export const linear = (channel: number): number => {
  const size = Math.abs(channel);
  if (size <= GAMMA.knee) {
    return channel / GAMMA.slope;
  }
  return Math.sign(channel) * ((size + GAMMA.offset) / (PLACE_STEP + GAMMA.offset)) ** GAMMA.power;
};

/** @internal */
export const encoded = (channel: number): number => {
  const size = Math.abs(channel);
  if (size <= GAMMA.linearKnee) {
    return channel * GAMMA.slope;
  }
  const curved = (PLACE_STEP + GAMMA.offset) * size ** (FULL_SHARE / GAMMA.power) - GAMMA.offset;
  return Math.sign(channel) * curved;
};

/**
 * @hime5 dorvelin.color.row
 * @internal
 */
export interface Row {
  readonly first: number;
  readonly second: number;
  readonly third: number;
}

/** @internal */
export const dot = (row: Row, by: Row): number =>
  row.first * by.first + row.second * by.second + row.third * by.third;

/** @hime5 dorvelin.color.to-cone */
const TO_CONE = {
  long: { first: 0.4122214708, second: 0.5363325363, third: 0.0514459929 },
  medium: { first: 0.2119034982, second: 0.6806995451, third: 0.1073969566 },
  short: { first: 0.0883024619, second: 0.2817188376, third: 0.6299787005 },
} as const;

/** @hime5 dorvelin.color.to-oklab */
const TO_OKLAB = {
  lightness: { first: 0.2104542553, second: 0.793617785, third: -0.0040720468 },
  greenRed: { first: 1.9779984951, second: -2.428592205, third: 0.4505937099 },
  blueYellow: { first: 0.0259040371, second: 0.7827717662, third: -0.808675766 },
} as const;

/** @hime5 dorvelin.color.from-oklab */
const FROM_OKLAB = {
  long: { first: 1, second: 0.3963377774, third: 0.2158037573 },
  medium: { first: 1, second: -0.1055613458, third: -0.0638541728 },
  short: { first: 1, second: -0.0894841775, third: -1.291485548 },
} as const;

/** @hime5 dorvelin.color.from-cone */
const FROM_CONE = {
  red: { first: 4.0767416621, second: -3.3077115913, third: 0.2309699292 },
  green: { first: -1.2684380046, second: 2.6097574011, third: -0.3413193965 },
  blue: { first: -0.0041960863, second: -0.7034186147, third: 1.707614701 },
} as const;

/** @hime5 dorvelin.color.cube */
const CUBE = 3;

const rgbToOklab = ({ red, green, blue, alpha }: Rgb): Oklab => {
  const light = { first: linear(red), second: linear(green), third: linear(blue) };
  const cones = {
    first: Math.cbrt(dot(TO_CONE.long, light)),
    second: Math.cbrt(dot(TO_CONE.medium, light)),
    third: Math.cbrt(dot(TO_CONE.short, light)),
  };
  return {
    lightness: dot(TO_OKLAB.lightness, cones),
    greenRed: dot(TO_OKLAB.greenRed, cones),
    blueYellow: dot(TO_OKLAB.blueYellow, cones),
    alpha,
  };
};

/** @internal */
export const clipped = ({ red, green, blue, alpha }: Rgb): Rgb => ({
  red: unit(red),
  green: unit(green),
  blue: unit(blue),
  alpha,
});

const oklabToRgb = ({ lightness, greenRed, blueYellow, alpha }: Oklab): Rgb => {
  const lab = { first: lightness, second: greenRed, third: blueYellow };
  const cones = {
    first: dot(FROM_OKLAB.long, lab) ** CUBE,
    second: dot(FROM_OKLAB.medium, lab) ** CUBE,
    third: dot(FROM_OKLAB.short, lab) ** CUBE,
  };
  const channel = (row: Row): number => encoded(dot(row, cones));
  return {
    red: channel(FROM_CONE.red),
    green: channel(FROM_CONE.green),
    blue: channel(FROM_CONE.blue),
    alpha,
  };
};

/** @hime5 dorvelin.color.half-turn */
const HALF_TURN = 180;

/** @hime5 dorvelin.color.gray-chroma */
const GRAY_CHROMA = 0.0001;

/** @stability experimental */
export const rgbToOklch = (color: Rgb): Oklch => {
  const { lightness, greenRed, blueYellow, alpha } = rgbToOklab(color);
  const chroma = Math.hypot(greenRed, blueYellow);
  if (chroma < GRAY_CHROMA) {
    return { lightness, chroma: NO_AMOUNT, hue: NO_AMOUNT, alpha };
  }
  const hue = turned((Math.atan2(blueYellow, greenRed) * HALF_TURN) / Math.PI);
  return { lightness, chroma, hue, alpha };
};

/** @internal */
export const oklchToWide = ({ lightness, chroma, hue, alpha }: Oklch): Rgb => {
  const angle = (hue * Math.PI) / HALF_TURN;
  return oklabToRgb({
    lightness,
    greenRed: chroma * Math.cos(angle),
    blueYellow: chroma * Math.sin(angle),
    alpha,
  });
};

/** @stability experimental */
export const oklchToRgb = (color: Oklch): Rgb => clipped(oklchToWide(color));

/** @stability experimental */
export const mixedColor = (from: Rgb, to: Rgb, amount: number): Rgb => {
  const start = rgbToOklab(from);
  const end = rgbToOklab(to);
  const between = (first: number, second: number): number => first + (second - first) * amount;
  const mixed = oklabToRgb({
    lightness: between(start.lightness, end.lightness),
    greenRed: between(start.greenRed, end.greenRed),
    blueYellow: between(start.blueYellow, end.blueYellow),
    alpha: between(start.alpha, end.alpha),
  });
  return clipped(mixed);
};

/** @hime5 dorvelin.color.luminance */
const LUMINANCE = { first: 0.2126, second: 0.7152, third: 0.0722 } as const;

/** @hime5 dorvelin.color.flare */
const FLARE = 0.05;

const luminance = ({ red, green, blue }: Rgb): number =>
  dot(LUMINANCE, { first: linear(red), second: linear(green), third: linear(blue) });

/** @stability experimental */
export const contrastBetween = (first: Rgb, second: Rgb): number => {
  const one = luminance(first) + FLARE;
  const other = luminance(second) + FLARE;
  return Math.max(one, other) / Math.min(one, other);
};

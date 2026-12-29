import { contrastBetween, hexOf as rgbHexOf, oklchToRgb } from "@r_masseater/dorvelin/color";
import { Schema } from "effect";

/**
 * @hime5 plover.theme.oklch-color
 * @internal
 */
export const OklchColorSchema = Schema.Struct({
  lightness: Schema.Finite,
  chroma: Schema.Finite,
  hue: Schema.Finite,
});

/** @stability experimental */
export type OklchColor = typeof OklchColorSchema.Type;

/** @hime5 plover.theme.digits */
const DIGITS = { chroma: 4, degrees: 2 };

/** @hime5 plover.theme.percent */
const PERCENT = 100;

/** @hime5 plover.theme.opaque */
const OPAQUE = 1;

const rgbOf = (color: OklchColor): ReturnType<typeof oklchToRgb> =>
  oklchToRgb({ ...color, alpha: OPAQUE });

/** @internal */
export const hexOf = (color: OklchColor): string => rgbHexOf(rgbOf(color));

/** @internal */
export const contrastOf = (one: OklchColor, other: OklchColor): number =>
  contrastBetween(rgbOf(one), rgbOf(other));

/** @internal */
export const cssOf = ({ lightness, chroma, hue }: OklchColor): string =>
  `oklch(${(lightness * PERCENT).toFixed(DIGITS.degrees)}% ${chroma.toFixed(DIGITS.chroma)} ${hue.toFixed(DIGITS.degrees)})`;

/** @stability experimental */
export const oklch = (lightness: number, chroma: number, hue: number): OklchColor => ({
  lightness,
  chroma,
  hue,
});

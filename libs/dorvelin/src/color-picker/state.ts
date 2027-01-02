import { Array as Arr, Boolean as Bool, Option, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";

import { AreaPoint } from "#/behaviors/index.ts";
import {
  ColorFormat,
  Gamut,
  HsvSchema,
  colorText,
  fittedIn,
  hsvToRgb,
  p3ToRgb,
  parseColor,
  rgbToHsv,
  rgbToP3,
} from "#/color/index.ts";
import type { Hsv, Rgb } from "#/color/index.ts";
import { FULL_SHARE, PERCENT_SCALE, SINGLE_UNIT } from "#/numbers.ts";

/**
 * @hime5 dorvelin.color-picker.channel
 * @internal
 */
export const CHANNEL = { hue: "hue", alpha: "alpha" } as const;

/** @internal */
export type AnyChannel = keyof typeof CHANNEL;

/**
 * @hime5 dorvelin.color-picker.swatch
 * @stability experimental
 */
export const ColorSwatch = Schema.Struct({ value: Schema.String, label: Schema.String });

/**
 * @hime5 dorvelin.color-picker.labels
 * @stability experimental
 */
export const ColorPickerLabels = Schema.Struct({
  area: Schema.String,
  hue: Schema.String,
  alpha: Schema.String,
  text: Schema.String,
});

/**
 * @hime5 dorvelin.color-picker.props
 * @stability experimental
 */
export const ColorPickerProps = Schema.Struct({
  value: Schema.NullOr(Schema.String),
  format: Schema.optional(ColorFormat),
  gamut: Schema.optional(Gamut),
  alpha: Schema.optional(Schema.Boolean),
  swatches: ColorSwatch.pipe(Schema.Array, Schema.optional),
  label: Schema.optional(Schema.String),
  labels: Schema.optional(ColorPickerLabels),
  name: Schema.optional(Schema.String),
  disabled: Schema.optional(Schema.Boolean),
  readOnly: Schema.optional(Schema.Boolean),
});

/** @internal */
export type Props = typeof ColorPickerProps.Type;

/**
 * @hime5 dorvelin.color-picker.events
 * @stability experimental
 */
export const ColorPickerEvents = UiSchema.TaggedEnum({
  Changed: { value: Schema.String, settled: Schema.Boolean },
});

/** @stability experimental */
export const colorPickerEvents = (): typeof ColorPickerEvents => ColorPickerEvents;

/**
 * @hime5 dorvelin.color-picker.model
 * @internal
 */
export const PickerModel = Schema.Struct({
  held: HsvSchema,
  typed: Schema.NullOr(Schema.String),
  before: Schema.NullOr(Schema.Struct({ held: HsvSchema, value: Schema.String })),
});

/** @internal */
export type Model = typeof PickerModel.Type;

/**
 * @hime5 dorvelin.color-picker.message
 * @internal
 */
export const PickerMessage = UiSchema.TaggedEnum({
  Pulled: { point: AreaPoint },
  Slid: {
    channel: Schema.Enum(CHANNEL),
    amount: Schema.String,
    settled: Schema.Boolean,
  },
  Typed: { text: Schema.String },
  Entered: {},
  Chose: { value: Schema.String },
});

/**
 * @hime5 dorvelin.color-picker.english
 * @internal
 */
export const ENGLISH = {
  area: "Saturation and brightness",
  hue: "Hue",
  alpha: "Opacity",
  text: "Color",
} as const;

/** @hime5 dorvelin.color-picker.black */
const BLACK: Hsv = { hue: 0, saturation: 0, value: 0, alpha: 1 };

const asRgb = ({ gamut = Gamut.enums.srgb }: Props, color: Hsv): Rgb => {
  const rgb = hsvToRgb(color);
  if (gamut === Gamut.enums.p3) {
    return p3ToRgb(rgb);
  }
  return rgb;
};

const asHsv = ({ gamut = Gamut.enums.srgb }: Props, color: Rgb): Hsv => {
  const fitted = fittedIn(color, gamut);
  if (gamut === Gamut.enums.p3) {
    return rgbToHsv(rgbToP3(fitted));
  }
  return rgbToHsv(fitted);
};

/** @internal */
export const written = (props: Props, color: Hsv): string => {
  const { format = ColorFormat.enums.hex, alpha = false } = props;
  const rgb = asRgb(props, color);
  return colorText(
    { ...rgb, alpha: [SINGLE_UNIT, rgb.alpha][Number(alpha)] ?? SINGLE_UNIT },
    format,
  );
};

/** @internal */
export const shownColor = (props: Props, held: Hsv): Hsv =>
  pipe(
    Option.fromNullOr(props.value),
    Option.flatMap(parseColor),
    Option.match({
      onNone: () => held,
      onSome: (color) => {
        const isHeld =
          colorText(color, ColorFormat.enums.oklch) ===
          colorText(asRgb(props, held), ColorFormat.enums.oklch);
        if (isHeld || written(props, held) === props.value) {
          return held;
        }
        return asHsv(props, color);
      },
    }),
  );

/** @internal */
export const startColor = (props: Props): Hsv => shownColor(props, BLACK);

/** @internal */
export const rewritten = (props: Props, text: string): Option.Option<string> =>
  pipe(
    parseColor(text),
    Option.map((color) => written(props, asHsv(props, color))),
  );

/** @internal */
export const pureHue = (props: Props, { hue }: Hsv): string => {
  const color = asRgb(props, { hue, saturation: 1, value: 1, alpha: 1 });
  return colorText(
    color,
    Bool.match(props.gamut === Gamut.enums.p3, {
      onFalse: () => ColorFormat.enums.hex,
      onTrue: () => ColorFormat.enums.p3,
    }),
  );
};

const areaText = ({ saturation, value }: Hsv): string =>
  pipe(
    [saturation, value],
    Arr.map((part) => `${Math.round(part * PERCENT_SCALE)}%`),
    Arr.join(", "),
  );

/** @internal */
export const isSameColor = (props: Props, first: string, second: string): boolean =>
  pipe(
    Option.all([rewritten(props, first), rewritten(props, second)]),
    Option.exists(([one, other]) => one === other),
  );

/** @internal */
export const slid = (color: Hsv, channel: AnyChannel, amount: string): Hsv =>
  ({
    hue: { ...color, hue: Number(amount) },
    alpha: { ...color, alpha: Number(amount) },
  })[channel];

/** @internal */
export const thumbMarks = (
  color: Hsv,
  label: string,
): Readonly<
  Record<
    "aria-label" | "aria-valuemin" | "aria-valuemax" | "aria-valuenow" | "aria-valuetext",
    string
  > & {
    role: "slider";
    tabindex: "0";
  }
> => ({
  role: "slider",
  tabindex: "0",
  "aria-label": label,
  "aria-valuemin": "0",
  "aria-valuemax": "100",
  "aria-valuenow": String(Math.round(color.saturation * PERCENT_SCALE)),
  "aria-valuetext": areaText(color),
});

/** @internal */
export const thumbPlace = ({
  saturation,
  value,
}: Hsv): Readonly<{ position: "absolute"; left: string; top: string }> => ({
  position: "absolute",
  left: `${saturation * PERCENT_SCALE}%`,
  top: `${(FULL_SHARE - value) * PERCENT_SCALE}%`,
});

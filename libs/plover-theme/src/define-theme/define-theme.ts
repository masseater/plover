import { Option, Predicate, Record as Rec, Schema, Struct, pipe } from "effect";

import { OklchColorSchema, cssOf } from "#/oklch-color/index.ts";
import type { OklchColor } from "#/oklch-color/index.ts";

/**
 * @hime5 plover.theme.tone-pair
 * @internal
 */
export const TonePairSchema = Schema.Struct({
  surface: OklchColorSchema,
  foreground: OklchColorSchema,
  border: Schema.optional(OklchColorSchema),
  text: Schema.optional(OklchColorSchema),
});

/** @stability experimental */
export type TonePair = typeof TonePairSchema.Type;

/** @hime5 plover.theme.tone-fields */
const TONE_FIELDS = {
  card: TonePairSchema,
  popover: TonePairSchema,
  primary: TonePairSchema,
  secondary: TonePairSchema,
  muted: TonePairSchema,
  accent: TonePairSchema,
  destructive: TonePairSchema,
  warning: TonePairSchema,
  success: TonePairSchema,
};

/** @stability experimental */
export type PairedToken = keyof typeof TONE_FIELDS;

/** @hime5 plover.theme.tones */
const TONES = pipe(
  TONE_FIELDS,
  Struct.omit(["popover"]),
  Rec.map((_field, name) => name),
);

/** @stability experimental */
export type BuiltInTone = keyof typeof TONES;

/** @stability experimental */
export const tones = (): typeof TONES => TONES;

/**
 * @internal
 * @hime5 plover.plover-theme.src.define-theme.paired-tokens
 */
export const PAIRED_TOKENS = Struct.keys(TONE_FIELDS);

export const pairedTokens = (): typeof PAIRED_TOKENS => PAIRED_TOKENS;

/**
 * @hime5 plover.theme.semantic-palette
 * @internal
 */
export const SemanticPaletteSchema = Schema.Struct({
  background: OklchColorSchema,
  foreground: OklchColorSchema,
  ...TONE_FIELDS,
  border: OklchColorSchema,
  input: OklchColorSchema,
  ring: OklchColorSchema,
});

/** @stability experimental */
export type SemanticPalette = typeof SemanticPaletteSchema.Type;

/**
 * @hime5 plover.theme.mode
 * @stability experimental
 */
export const MODES = ["light", "dark"] as const;

/** @stability experimental */
export type Mode = (typeof MODES)[number];

/**
 * @stability experimental
 * @hime5 plover.plover-theme.src.define-theme.color-scheme
 */
export type ColorScheme = Mode | `${(typeof MODES)[0]} ${(typeof MODES)[1]}`;

/** @stability experimental */
export type Modes<Scheme extends ColorScheme, Value> = Scheme extends "light"
  ? { readonly light: Value }
  : Scheme extends "dark"
    ? { readonly dark: Value }
    : { readonly light: Value; readonly dark: Value };

/**
 * @stability experimental
 */
export type Radius = Exclude<Space, "xs" | "xl">;

/**
 * @hime5 plover.theme.density
 * @stability experimental
 */
export type Density = "compact" | "default" | "comfortable";

/**
 * @hime5 plover.theme.heading-weight
 * @stability experimental
 */
export type HeadingWeight = "light" | "regular" | "bold" | "black";

/**
 * @hime5 plover.theme.font-name
 * @stability experimental
 */
export type FontName =
  | "system"
  | "noto-sans-jp"
  | "zen-kaku-gothic-new"
  | "zen-maru-gothic"
  | "biz-udpgothic"
  | "m-plus-rounded-1c"
  | "shippori-mincho-b1"
  | "dela-gothic-one"
  | "dotgothic16"
  | "ibm-plex-mono"
  | "jetbrains-mono"
  | "roboto-flex"
  | "yakuhanjps"
  | "cantarell"
  | "barlow-condensed";

/**
 * @hime5 plover.theme.font-choice
 * @stability experimental
 */
export type FontChoice = FontName | readonly [FontName, ...FontName[]];

/**
 * @hime5 plover.theme.fonts
 * @stability experimental
 */
export interface Fonts {
  readonly body: FontChoice;
  readonly display: FontChoice;
  readonly mono: FontChoice;
}

/** @stability experimental */
export type ThemeSpec<Scheme extends ColorScheme, Tones extends string, Series extends string> = {
  readonly colorScheme: Scheme;
  readonly tones?: Readonly<Record<Tones, Modes<Scheme, TonePair>>> | undefined;
  readonly series?: Readonly<Record<Series, Modes<Scheme, OklchColor>>> | undefined;
  readonly radius?: Radius | undefined;
  readonly density?: Density | undefined;
  readonly fonts?: Partial<Fonts> | undefined;
  readonly headingWeight?: HeadingWeight | undefined;
  readonly backdrop?: readonly OklchColor[] | undefined;
} & Modes<Scheme, SemanticPalette>;

/**
 * @hime5 plover.theme.theme-type-id
 * @internal
 */
export const ThemeTypeId: unique symbol = Symbol.for("@r_masseater/plover/Theme");

/** @stability experimental */
export interface Theme<Tones extends string = string, Series extends string = string> {
  readonly [ThemeTypeId]?: { readonly tones: Tones; readonly series: Series } | undefined;
  readonly colorScheme: ColorScheme;
  readonly light?: SemanticPalette | undefined;
  readonly dark?: SemanticPalette | undefined;
  readonly tones: Readonly<Record<string, Readonly<Partial<Record<Mode, TonePair>>>>>;
  readonly series: Readonly<Record<string, Readonly<Partial<Record<Mode, OklchColor>>>>>;
  readonly radius: Radius;
  readonly density: Density;
  readonly fonts: Fonts;
  readonly headingWeight: HeadingWeight;
  readonly backdrop: readonly OklchColor[];
}

/** @hime5 plover.theme.defaults */
const DEFAULTS = {
  radius: "md",
  density: "default",
  fonts: { body: "system", display: "system", mono: "system" },
  headingWeight: "bold",
} as const;

/** @stability experimental */
export const defineTheme = <
  const Scheme extends ColorScheme,
  const Tones extends string = never,
  const Series extends string = never,
>(
  spec: ThemeSpec<Scheme, Tones, Series>,
): Theme<Tones, Series> => {
  const modes: Partial<Record<Mode, SemanticPalette>> = spec;
  return {
    colorScheme: spec.colorScheme,
    light: modes.light,
    dark: modes.dark,
    tones: spec.tones ?? {},
    series: spec.series ?? {},
    radius: spec.radius ?? DEFAULTS.radius,
    density: spec.density ?? DEFAULTS.density,
    fonts: { ...DEFAULTS.fonts, ...spec.fonts },
    headingWeight: spec.headingWeight ?? DEFAULTS.headingWeight,
    backdrop: spec.backdrop ?? [],
  };
};

/** @internal */
export const backgroundsOf = (theme: Theme): Readonly<Record<string, string>> =>
  pipe(
    { light: theme.light, dark: theme.dark },
    Rec.filter(Predicate.isNotUndefined),
    Rec.map((palette) => cssOf(palette.background)),
  );

/** @internal */
export const backgroundOf = (theme: Theme): string =>
  pipe(
    Option.fromUndefinedOr(theme.light),
    Option.orElse(() => Option.fromUndefinedOr(theme.dark)),
    Option.match({ onNone: () => "Canvas", onSome: (palette) => cssOf(palette.background) }),
  );

/**
 * @hime5 plover.design-system.space
 * @stability experimental
 */
export type Space = "none" | "xs" | "sm" | "md" | "lg" | "xl";

/** @stability experimental */
export type Size = Exclude<Space, "none">;

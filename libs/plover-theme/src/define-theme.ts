import { Option, pipe } from "effect";

import { cssOf } from "./color.ts";
import type { OklchColor } from "./color.ts";

/**
 * @hime5 plover.theme.tone-pair
 * @stability experimental
 */
export interface TonePair {
  readonly surface: OklchColor;
  readonly foreground: OklchColor;
  readonly border?: OklchColor | undefined;
  readonly text?: OklchColor | undefined;
}

/**
 * @hime5 plover.theme.tone
 * @stability experimental
 */
export const Tone = {
  card: "card",
  popover: "popover",
  primary: "primary",
  secondary: "secondary",
  muted: "muted",
  accent: "accent",
  destructive: "destructive",
  warning: "warning",
  success: "success",
} as const;

/** @stability experimental */
export const tones = (): typeof Tone => Tone;

/** @stability experimental */
export type PairedToken = (typeof Tone)[keyof typeof Tone];

/** @internal */
export const PAIRED_TOKENS = [
  Tone.card,
  Tone.popover,
  Tone.primary,
  Tone.secondary,
  Tone.muted,
  Tone.accent,
  Tone.destructive,
  Tone.warning,
  Tone.success,
] as const;

export const pairedTokens = (): typeof PAIRED_TOKENS => PAIRED_TOKENS;

/**
 * @hime5 plover.theme.semantic-palette
 * @stability experimental
 */
export interface SemanticPalette {
  readonly background: OklchColor;
  readonly foreground: OklchColor;
  readonly card: TonePair;
  readonly popover: TonePair;
  readonly primary: TonePair;
  readonly secondary: TonePair;
  readonly muted: TonePair;
  readonly accent: TonePair;
  readonly destructive: TonePair;
  readonly warning: TonePair;
  readonly success: TonePair;
  readonly border: OklchColor;
  readonly input: OklchColor;
  readonly ring: OklchColor;
}

/**
 * @hime5 plover.theme.mode
 * @stability experimental
 */
export const MODES = ["light", "dark"] as const;

/** @stability experimental */
export type Mode = (typeof MODES)[number];

/**
 * @hime5 plover.theme.color-scheme
 * @internal
 */
export const COLOR_SCHEMES = [...MODES, "light dark"] as const;

/** @stability experimental */
export type ColorScheme = (typeof COLOR_SCHEMES)[number];

/** @stability experimental */
export type Modes<Scheme extends ColorScheme, Value> = Scheme extends "light"
  ? { readonly light: Value }
  : Scheme extends "dark"
    ? { readonly dark: Value }
    : { readonly light: Value; readonly dark: Value };

/**
 * @hime5 plover.theme.radius
 * @hime5-distinct corner radii of the theme follow their own scale, which has no extra small or extra large step
 * @stability experimental
 */
export const RADII = ["none", "sm", "md", "lg"] as const;

/** @stability experimental */
export type Radius = (typeof RADII)[number];

/**
 * @hime5 plover.theme.density
 * @stability experimental
 */
export const DENSITIES = ["compact", "default", "comfortable"] as const;

/** @stability experimental */
export type Density = (typeof DENSITIES)[number];

/**
 * @hime5 plover.theme.heading-weight
 * @stability experimental
 */
export const HEADING_WEIGHTS = ["light", "regular", "bold"] as const;

/** @stability experimental */
export type HeadingWeight = (typeof HEADING_WEIGHTS)[number];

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
  | "roboto-flex";

/**
 * @hime5 plover.theme.fonts
 * @stability experimental
 */
export interface Fonts {
  readonly body: FontName;
  readonly display: FontName;
  readonly mono: FontName;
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

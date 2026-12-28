import {
  defaultTheme,
  defineTheme,
  palettesFromSeed,
  themeVariables,
} from "@r_masseater/plover-theme/index.ts";
import type {
  FontName,
  OklchColor,
  SemanticPalette,
  Theme,
  TonePair,
} from "@r_masseater/plover-theme/index.ts";
import { Array as Arr, Option, Predicate, Schema, Struct, pipe } from "effect";

/** @hime5 plover.theme-tuner.color */
const Color = Schema.Struct({
  lightness: Schema.Finite,
  chroma: Schema.Finite,
  hue: Schema.Finite,
});

/** @hime5 plover.theme-tuner.pair */
const Pair = Schema.Struct({
  surface: Color,
  foreground: Color,
  border: Schema.optional(Color),
  text: Schema.optional(Color),
});

/** @hime5 plover.theme-tuner.palette */
const Palette = Schema.Struct({
  background: Color,
  foreground: Color,
  card: Pair,
  popover: Pair,
  primary: Pair,
  secondary: Pair,
  muted: Pair,
  accent: Pair,
  destructive: Pair,
  warning: Pair,
  success: Pair,
  border: Color,
  input: Color,
  ring: Color,
});

/**
 * @hime5 plover.theme-tuner.radii
 * @internal
 */
export const RADII = ["none", "sm", "md", "lg"] as const;

/**
 * @hime5 plover.theme-tuner.densities
 * @internal
 */
export const DENSITIES = ["compact", "default", "comfortable"] as const;

/**
 * @hime5 plover.theme-tuner.weights
 * @internal
 */
export const WEIGHTS = ["light", "regular", "bold"] as const;

/**
 * @hime5 plover.theme-tuner.modes
 * @internal
 */
export const MODES = ["light", "dark"] as const;

/** @internal */
export type TunedMode = (typeof MODES)[number];

/**
 * @hime5 plover.theme-tuner.paired
 * @internal
 */
export const PAIRED = [
  "primary",
  "secondary",
  "accent",
  "muted",
  "card",
  "popover",
  "destructive",
  "warning",
  "success",
] as const;

/** @internal */
export type PairedName = (typeof PAIRED)[number];

/**
 * @hime5 plover.theme-tuner.sides
 * @internal
 */
export const SIDES = ["surface", "foreground"] as const;

/** @internal */
export type Side = (typeof SIDES)[number];

/**
 * @hime5 plover.theme-tuner.spec
 * @internal
 */
export const Spec = Schema.Struct({
  primaryHue: Schema.Finite,
  neutralHue: Schema.Finite,
  radius: Schema.Literals(RADII),
  density: Schema.Literals(DENSITIES),
  headingWeight: Schema.Literals(WEIGHTS),
  body: Schema.String,
  display: Schema.String,
  light: Palette,
  dark: Palette,
});

/** @internal */
export type TunedSpec = typeof Spec.Type;

/**
 * @hime5 plover.theme-tuner.spec-patch
 * @internal
 */
export const SpecPatch = Spec.mapFields(Struct.map(Schema.optionalKey));

/** @internal */
export type TunedPatch = typeof SpecPatch.Type;

const isTheme = (value: unknown): value is Theme =>
  Predicate.hasProperty(value, "colorScheme") &&
  Predicate.hasProperty(value, "tones") &&
  Predicate.hasProperty(value, "series") &&
  Predicate.hasProperty(value, "fonts");

/**
 * @hime5 plover.theme-tuner.theme-schema
 * @internal
 */
export const ThemeSchema = Schema.declare(isTheme);

/** @hime5 plover.theme-tuner.shown-page */
const ShownPage = Schema.Struct({ name: Schema.String, file: Schema.String });

/**
 * @hime5 plover.theme-tuner.setup
 * @internal
 */
export const Setup = Schema.Struct({
  theme: ThemeSchema,
  pages: Schema.Array(ShownPage),
});

/** @internal */
export type TunerSetup = typeof Setup.Type;

/** @hime5 plover.theme-tuner.system-font */
const SYSTEM_FONT: FontName = "system";

/** @hime5 plover.theme-tuner.fallback-hue */
const FALLBACK_HUE = 260;

const firstPalette = (theme: Theme): Option.Option<SemanticPalette> =>
  Option.orElse(Option.fromUndefinedOr(theme.light), () => Option.fromUndefinedOr(theme.dark));

const huesOf = (theme: Theme): Readonly<{ primary: number; neutral: number }> =>
  Option.match(firstPalette(theme), {
    onNone: () => ({ primary: FALLBACK_HUE, neutral: FALLBACK_HUE }),
    onSome: (palette) => ({
      primary: palette.primary.surface.hue,
      neutral: palette.background.hue,
    }),
  });

/** @internal */
export const seededPalettes = (
  spec: Readonly<{ primaryHue: number; neutralHue: number }>,
): { readonly light: SemanticPalette; readonly dark: SemanticPalette } =>
  palettesFromSeed({ primaryHue: spec.primaryHue, neutralHue: spec.neutralHue });

/** @internal */
export const specOf = (theme: Theme): TunedSpec => {
  const hues = huesOf(theme);
  const seeded = seededPalettes({ primaryHue: hues.primary, neutralHue: hues.neutral });
  return {
    primaryHue: hues.primary,
    neutralHue: hues.neutral,
    radius: theme.radius,
    density: theme.density,
    headingWeight: theme.headingWeight,
    body: theme.fonts.body,
    display: theme.fonts.display,
    light: theme.light ?? seeded.light,
    dark: theme.dark ?? seeded.dark,
  };
};

/** @internal */
export const defaultSpec = (): TunedSpec => specOf(defaultTheme());

/** @internal */
export const fontsOffered = (theme: Theme): readonly FontName[] => {
  const named: readonly FontName[] = [theme.fonts.body, theme.fonts.display, SYSTEM_FONT];
  return Arr.dedupe(named);
};

const fontNamed = (theme: Theme, wanted: string, fallback: FontName): FontName =>
  pipe(
    fontsOffered(theme),
    Arr.findFirst((name) => name === wanted),
    Option.getOrElse(() => fallback),
  );

/** @internal */
export const tunedTheme = (base: Theme, spec: TunedSpec): Theme => {
  const tuned = defineTheme({
    colorScheme: "light dark",
    light: spec.light,
    dark: spec.dark,
    radius: spec.radius,
    density: spec.density,
    headingWeight: spec.headingWeight,
    fonts: {
      body: fontNamed(base, spec.body, base.fonts.body),
      display: fontNamed(base, spec.display, base.fonts.display),
      mono: base.fonts.mono,
    },
    backdrop: base.backdrop,
  });
  return { ...tuned, tones: base.tones, series: base.series };
};

/** @internal */
export const tunedCss = (base: Theme, spec: TunedSpec): string =>
  themeVariables(tunedTheme(base, spec));

/** @internal */
export const pairIn = (spec: TunedSpec, mode: TunedMode, name: PairedName): TonePair =>
  spec[mode][name];

/** @internal */
export const withColor = (
  spec: TunedSpec,
  where: Readonly<{ mode: TunedMode; name: PairedName; side: Side }>,
  color: OklchColor,
): TunedPatch => {
  const palette = spec[where.mode];
  const pair = palette[where.name];
  const changed = { ...palette, [where.name]: { ...pair, [where.side]: color } };
  return { [where.mode]: changed };
};

/** @hime5 plover.theme-tuner.changed-color */
const ChangedColor = Schema.Struct({
  mode: Schema.Literals(MODES),
  name: Schema.Literals(PAIRED),
  side: Schema.Literals(SIDES),
  color: Color,
});

/** @hime5 plover.theme-tuner.changed */
type Changed = typeof ChangedColor.Type;

/**
 * @hime5 plover.theme-tuner.pick
 * @internal
 */
export const Pick = Schema.Struct({
  primaryHue: Schema.Finite,
  neutralHue: Schema.Finite,
  radius: Schema.Literals(RADII),
  density: Schema.Literals(DENSITIES),
  headingWeight: Schema.Literals(WEIGHTS),
  fonts: Schema.Struct({ body: Schema.String, display: Schema.String }),
  colorsBesidesSeed: Schema.Array(ChangedColor),
});

/** @internal */
export type TunedPick = typeof Pick.Type;

const sameColor = (one: OklchColor, other: OklchColor): boolean =>
  one.lightness === other.lightness && one.chroma === other.chroma && one.hue === other.hue;

const changesIn = (spec: TunedSpec, mode: TunedMode): readonly Changed[] => {
  const seeded = seededPalettes(spec)[mode];
  return pipe(
    PAIRED,
    Arr.flatMap((name) =>
      pipe(
        SIDES,
        Arr.map((side) => ({ mode, name, side, color: spec[mode][name][side] })),
        Arr.filter((change) => !sameColor(change.color, seeded[name][change.side])),
      ),
    ),
  );
};

/** @internal */
export const pickOf = (spec: TunedSpec): TunedPick => ({
  primaryHue: spec.primaryHue,
  neutralHue: spec.neutralHue,
  radius: spec.radius,
  density: spec.density,
  headingWeight: spec.headingWeight,
  fonts: { body: spec.body, display: spec.display },
  colorsBesidesSeed: pipe(
    MODES,
    Arr.flatMap((mode) => changesIn(spec, mode)),
  ),
});

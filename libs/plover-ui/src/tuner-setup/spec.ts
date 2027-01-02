import {
  MODES,
  SemanticPaletteSchema,
  defaultTheme,
  defineTheme,
  pairedTokens,
  palettesFromSeed,
} from "@r_masseater/plover-theme/define-theme";
import type {
  Mode,
  PairedToken,
  FontChoice,
  SemanticPalette,
  Theme,
  TonePair,
} from "@r_masseater/plover-theme/define-theme";
import { OklchColorSchema } from "@r_masseater/plover-theme/oklch-color";
import type { OklchColor } from "@r_masseater/plover-theme/oklch-color";
import {
  densities,
  headingWeights,
  radii,
  themeVariables,
} from "@r_masseater/plover-theme/theme-css";
import { namesIn } from "@r_masseater/plover-theme/theme-fonts";
import { Array as Arr, Option, Predicate, Schema, Struct, pipe } from "effect";

/**
 * @hime5 plover.theme-tuner.sides
 * @internal
 */
export const SIDES = pipe(
  SemanticPaletteSchema.fields.card.fields,
  Struct.omit(["border", "text"]),
  Struct.keys,
);

/** @internal */
export type Side = (typeof SIDES)[number];

/**
 * @hime5 plover.theme-tuner.spec
 * @internal
 */
export const Spec = Schema.Struct({
  primaryHue: Schema.Finite,
  neutralHue: Schema.Finite,
  radius: Schema.Literals(radii()),
  density: Schema.Literals(densities()),
  headingWeight: Schema.Literals(headingWeights()),
  body: Schema.String,
  display: Schema.String,
  light: SemanticPaletteSchema,
  dark: SemanticPaletteSchema,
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

const isTheme: Predicate.Refinement<unknown, Theme> = (value): value is Theme =>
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
const SYSTEM_FONT: FontChoice = "system";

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
export const fontLabel = (choice: FontChoice): string => pipe(namesIn(choice), Arr.join(", "));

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
    body: fontLabel(theme.fonts.body),
    display: fontLabel(theme.fonts.display),
    light: theme.light ?? seeded.light,
    dark: theme.dark ?? seeded.dark,
  };
};

/** @internal */
export const defaultSpec = (): TunedSpec => specOf(defaultTheme());

/** @internal */
export const fontsOffered = (theme: Theme): readonly string[] => {
  const named: readonly FontChoice[] = [theme.fonts.body, theme.fonts.display, SYSTEM_FONT];
  return pipe(named, Arr.map(fontLabel), Arr.dedupe);
};

const fontNamed = (theme: Theme, wanted: string, fallback: FontChoice): FontChoice =>
  pipe(
    [theme.fonts.body, theme.fonts.display, SYSTEM_FONT],
    Arr.findFirst((choice) => fontLabel(choice) === wanted),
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
export const pairIn = (spec: TunedSpec, mode: Mode, name: PairedToken): TonePair =>
  spec[mode][name];

/** @internal */
export const withColor = (
  spec: TunedSpec,
  where: Readonly<{ mode: Mode; name: PairedToken; side: Side }>,
  color: OklchColor,
): TunedPatch => {
  const palette = spec[where.mode];
  const pair = palette[where.name];
  const changed = { ...palette, [where.name]: { ...pair, [where.side]: color } };
  return { [where.mode]: changed };
};

/** @hime5 plover.theme-tuner.single-colors */
const SINGLE_COLORS = pipe(SemanticPaletteSchema.fields, Struct.omit(pairedTokens()), Struct.keys);

/** @hime5 plover.theme-tuner.pair-sides */
const PAIR_SIDES = Struct.keys(SemanticPaletteSchema.fields.card.fields);

/** @hime5 plover.theme-tuner.changed-color */
const ChangedColor = Schema.Struct({
  mode: Schema.Literals(MODES),
  name: pipe(SemanticPaletteSchema.fields, Struct.keys, Schema.Literals),
  side: pipe(PAIR_SIDES, Schema.Literals, Schema.optionalKey),
  color: Schema.NullOr(OklchColorSchema),
});

type Changed = typeof ChangedColor.Type;

/**
 * @hime5 plover.theme-tuner.pick
 * @internal
 */
export const Pick = Schema.Struct({
  primaryHue: Schema.Finite,
  neutralHue: Schema.Finite,
  radius: Schema.Literals(radii()),
  density: Schema.Literals(densities()),
  headingWeight: Schema.Literals(headingWeights()),
  fonts: Schema.Struct({ body: Schema.String, display: Schema.String }),
  colorsBesidesSeed: Schema.Array(ChangedColor),
});

/** @internal */
export type TunedPick = typeof Pick.Type;

const isSameColor = Option.makeEquivalence<OklchColor>(
  (one, other) =>
    one.lightness === other.lightness && one.chroma === other.chroma && one.hue === other.hue,
);

const changeOf = (
  place: Omit<Changed, "color">,
  { shown, seeded }: Readonly<Record<"shown" | "seeded", OklchColor | undefined>>,
): readonly Changed[] => {
  const color = Option.fromUndefinedOr(shown);
  if (isSameColor(color, Option.fromUndefinedOr(seeded))) {
    return [];
  }
  return [{ ...place, color: Option.getOrNull(color) }];
};

const changesIn = (spec: TunedSpec, mode: Mode): readonly Changed[] => {
  const palettes = { shown: spec[mode], seeded: seededPalettes(spec)[mode] };
  const singles = pipe(
    SINGLE_COLORS,
    Arr.flatMap((name) =>
      changeOf({ mode, name }, { shown: palettes.shown[name], seeded: palettes.seeded[name] }),
    ),
  );
  const pairs = pipe(
    pairedTokens(),
    Arr.flatMap((name) => {
      const { shown, seeded } = { shown: palettes.shown[name], seeded: palettes.seeded[name] };
      return pipe(
        PAIR_SIDES,
        Arr.flatMap((side) =>
          changeOf({ mode, name, side }, { shown: shown[side], seeded: seeded[side] }),
        ),
      );
    }),
  );
  return [...singles, ...pairs];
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

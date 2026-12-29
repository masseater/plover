import {
  Array as Arr,
  Number as Num,
  Option,
  Predicate,
  Record as Rec,
  Struct,
  pipe,
} from "effect";

import { PAIRED_TOKENS } from "#/define-theme/index.ts";
import type {
  Density,
  FontName,
  HeadingWeight,
  Mode,
  Radius,
  SemanticPalette,
  Size,
  Theme,
  TonePair,
} from "#/define-theme/index.ts";
import { cssOf, hexOf } from "#/oklch-color/index.ts";
import type { OklchColor } from "#/oklch-color/index.ts";
import { fallbackFaces, fontStackOf } from "#/theme-fonts/index.ts";

/** @hime5 plover.theme-css.radius */
const RADIUS: Readonly<Record<Radius, string>> = {
  none: "0",
  sm: "0.25rem",
  md: "0.5rem",
  lg: "0.875rem",
};

/** @internal */
export const radii = (): readonly Radius[] => Struct.keys(RADIUS);

/** @hime5 plover.theme-css.heading-weights */
const WEIGHTS: Readonly<Record<HeadingWeight, string>> = {
  light: "300",
  regular: "400",
  bold: "700",
  black: "900",
};

/** @internal */
export const headingWeights = (): readonly HeadingWeight[] => Struct.keys(WEIGHTS);

const SIZES: readonly Size[] = ["xs", "sm", "md", "lg", "xl"];

/** @hime5 plover.theme-css.spacing */
const SPACING: Readonly<Record<Density, readonly string[]>> = {
  compact: ["0.125rem", "0.25rem", "0.5rem", "0.875rem", "1.5rem"],
  default: ["0.25rem", "0.5rem", "1rem", "1.5rem", "2.5rem"],
  comfortable: ["0.375rem", "0.75rem", "1.25rem", "2rem", "3.25rem"],
};

/** @internal */
export const densities = (): readonly Density[] => Struct.keys(SPACING);

/** @hime5 plover.theme-css.mono-stack */
const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

/** @hime5 plover.theme-css.pick */
type Pick = <Value>(of: (palette: SemanticPalette) => Value) => readonly Value[];

const bothOf = (values: readonly string[]): string =>
  Arr.match(Arr.dedupe(values), {
    onEmpty: () => "transparent",
    onNonEmpty: ([light, ...rest]) =>
      pipe(
        Arr.head(rest),
        Option.match({
          onNone: () => light,
          onSome: (dark) => `light-dark(${light}, ${dark})`,
        }),
      ),
  });

const both = (values: readonly OklchColor[]): string => bothOf(pipe(values, Arr.map(cssOf)));

const optionalOf = (
  pairs: readonly TonePair[],
  fallback: string,
  of: (pair: TonePair) => OklchColor | undefined,
): string =>
  bothOf(
    pipe(
      pairs,
      Arr.map((pair) =>
        pipe(
          Option.fromUndefinedOr(of(pair)),
          Option.match({ onNone: () => fallback, onSome: cssOf }),
        ),
      ),
    ),
  );

const pairVariables = (name: string, pairs: readonly TonePair[]): readonly string[] => [
  `--ds-${name}: ${both(
    pipe(
      pairs,
      Arr.map((pair) => pair.surface),
    ),
  )};`,
  `--ds-${name}-fg: ${both(
    pipe(
      pairs,
      Arr.map((pair) => pair.foreground),
    ),
  )};`,
  `--ds-${name}-border: ${optionalOf(pairs, "var(--ds-border)", (pair) => pair.border)};`,
  `--ds-${name}-text: ${optionalOf(pairs, "var(--ds-fg)", (pair) => pair.text)};`,
];

const modesOf = (theme: Theme): readonly Mode[] =>
  pipe(
    [
      ["light", theme.light],
      ["dark", theme.dark],
    ] as const,
    Arr.filter(([, palette]) => Predicate.isNotUndefined(palette)),
    Arr.map(([mode]) => mode),
  );

const paletteVariables = (pick: Pick): readonly string[] => [
  `--ds-bg: ${both(pick((palette) => palette.background))};`,
  `--ds-fg: ${both(pick((palette) => palette.foreground))};`,
  `--ds-border: ${both(pick((palette) => palette.border))};`,
  `--ds-input: ${both(pick((palette) => palette.input))};`,
  `--ds-ring: ${both(pick((palette) => palette.ring))};`,
  ...pipe(
    PAIRED_TOKENS,
    Arr.flatMap((token) =>
      pairVariables(
        token,
        pick((palette) => palette[token]),
      ),
    ),
  ),
];

const extraVariables = (theme: Theme, modes: readonly Mode[]): readonly string[] => [
  ...pipe(
    Rec.toEntries(theme.tones),
    Arr.flatMap(([name, tone]) =>
      pairVariables(
        `tone-${name}`,
        pipe(
          modes,
          Arr.flatMap((mode) => Option.toArray(Option.fromUndefinedOr(tone[mode]))),
        ),
      ),
    ),
  ),
  ...pipe(
    Rec.toEntries(theme.series),
    Arr.map(
      ([name, series]) =>
        `--ds-series-${name}: ${both(
          pipe(
            modes,
            Arr.flatMap((mode) => Option.toArray(Option.fromUndefinedOr(series[mode]))),
          ),
        )};`,
    ),
  ),
];

const monoStack = (name: FontName): string => {
  if (name === "system") {
    return MONO;
  }
  return fontStackOf(name);
};

const shapeVariables = (theme: Theme): readonly string[] => [
  `--ds-radius: ${RADIUS[theme.radius]};`,
  ...pipe(
    SIZES,
    Arr.map((name, index) => `--ds-space-${name}: ${SPACING[theme.density][index] ?? "0"};`),
  ),
  `--ds-font-body: ${fontStackOf(theme.fonts.body)};`,
  `--ds-font-display: ${fontStackOf(theme.fonts.display)};`,
  `--ds-font-mono: ${monoStack(theme.fonts.mono)};`,
  `--ds-heading-weight: ${WEIGHTS[theme.headingWeight]};`,
  ...pipe(
    theme.backdrop,
    Arr.map((color, index) => `--ds-backdrop-${String(Num.increment(index))}: ${hexOf(color)};`),
  ),
];

const toneRules = (theme: Theme): readonly string[] => [
  ...pipe(
    [
      ...pipe(
        PAIRED_TOKENS,
        Arr.map((name) => [name, name] as const),
      ),
      ...pipe(
        Rec.keys(theme.tones),
        Arr.map((name) => [name, `tone-${name}`] as const),
      ),
    ],
    Arr.map(
      ([name, token]) =>
        `[data-tone="${name}"] { --t: var(--ds-${token}); --t-fg: var(--ds-${token}-fg); --t-border: var(--ds-${token}-border); --t-text: var(--ds-${token}-text); }`,
    ),
  ),
  ...pipe(
    Rec.keys(theme.series),
    Arr.map((name) => `[data-series="${name}"] { --series: var(--ds-series-${name}); }`),
  ),
];

const schemeClasses = (scheme: Theme["colorScheme"]): readonly string[] => {
  if (scheme === "light dark") {
    return [".dark { color-scheme: dark; }", ".light { color-scheme: light; }"];
  }
  return [];
};

/** @stability experimental */
export const themeVariables = (theme: Theme): string => {
  const modes = modesOf(theme);
  const pick: Pick = (of) =>
    pipe(
      modes,
      Arr.flatMap((mode) =>
        Option.fromUndefinedOr(theme[mode]).pipe(Option.map(of), Option.toArray),
      ),
    );
  const scheme = theme.colorScheme;
  return Arr.join(
    [
      ":root {",
      `  color-scheme: ${scheme};`,
      ...pipe(
        [...paletteVariables(pick), ...extraVariables(theme, modes), ...shapeVariables(theme)],
        Arr.map((line) => `  ${line}`),
      ),
      "}",
      ...schemeClasses(scheme),
      ...toneRules(theme),
      ...fallbackFaces(theme),
    ],
    "\n",
  );
};

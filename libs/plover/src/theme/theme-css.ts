import { Array as Arr, Number as Num, Option, Predicate, Record as Rec, pipe } from "effect";

import { cssOf, hexOf } from "./color.ts";
import type { OklchColor } from "./color.ts";
import { PAIRED_TOKENS } from "./define-theme.ts";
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
} from "./define-theme.ts";

/** @hime5 plover.theme-css.radius */
const RADIUS: Readonly<Record<Radius, string>> = {
  none: "0",
  sm: "0.25rem",
  md: "0.5rem",
  lg: "0.875rem",
};

/** @hime5 plover.theme-css.heading-weights */
const WEIGHTS: Readonly<Record<HeadingWeight, string>> = {
  light: "300",
  regular: "400",
  bold: "700",
};

const SIZES: readonly Size[] = ["xs", "sm", "md", "lg", "xl"];

/** @hime5 plover.theme-css.spacing */
const SPACING: Readonly<Record<Density, readonly string[]>> = {
  compact: ["0.125rem", "0.25rem", "0.5rem", "0.875rem", "1.5rem"],
  default: ["0.25rem", "0.5rem", "1rem", "1.5rem", "2.5rem"],
  comfortable: ["0.375rem", "0.75rem", "1.25rem", "2rem", "3.25rem"],
};

/** @hime5 plover.theme-css.font-stacks */
const STACKS: Readonly<Record<FontName, string>> = {
  system: "system-ui, sans-serif",
  "noto-sans-jp": '"Noto Sans JP Variable", system-ui, sans-serif',
  "zen-kaku-gothic-new": '"Zen Kaku Gothic New", system-ui, sans-serif',
  "biz-udpgothic": '"BIZ UDPGothic", system-ui, sans-serif',
  "m-plus-rounded-1c": '"M PLUS Rounded 1c", system-ui, sans-serif',
  "shippori-mincho-b1": '"Shippori Mincho B1", ui-serif, serif',
  "dela-gothic-one": '"Dela Gothic One", system-ui, sans-serif',
  dotgothic16: '"DotGothic16", system-ui, sans-serif',
  "ibm-plex-mono": '"IBM Plex Mono", ui-monospace, monospace',
  "roboto-flex": '"Roboto Flex Variable", system-ui, sans-serif',
};

/** @hime5 plover.theme-css.mono-stack */
const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

/** @hime5 plover.theme-css.pick */
type Pick = <Value>(of: (palette: SemanticPalette) => Value) => readonly Value[];

const both = (values: readonly OklchColor[]): string =>
  Arr.match(values, {
    onEmpty: () => "transparent",
    onNonEmpty: ([light, ...rest]) =>
      pipe(
        Arr.head(rest),
        Option.match({
          onNone: () => cssOf(light),
          onSome: (dark) => `light-dark(${cssOf(light)}, ${cssOf(dark)})`,
        }),
      ),
  });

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
  `--ds-${name}-border: ${pipe(
    pairs,
    Arr.flatMap((pair) => Option.toArray(Option.fromUndefinedOr(pair.border))),
    Option.liftPredicate(Arr.isReadonlyArrayNonEmpty),
    Option.match({ onNone: () => "var(--ds-border)", onSome: both }),
  )};`,
  `--ds-${name}-text: ${pipe(
    pairs,
    Arr.flatMap((pair) => Option.toArray(Option.fromUndefinedOr(pair.text))),
    Option.liftPredicate(Arr.isReadonlyArrayNonEmpty),
    Option.match({ onNone: () => "var(--ds-fg)", onSome: both }),
  )};`,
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
  return STACKS[name];
};

const shapeVariables = (theme: Theme): readonly string[] => [
  `--ds-radius: ${RADIUS[theme.radius]};`,
  ...pipe(
    SIZES,
    Arr.map((name, index) => `--ds-space-${name}: ${SPACING[theme.density][index] ?? "0"};`),
  ),
  `--ds-font-body: ${STACKS[theme.fonts.body]};`,
  `--ds-font-display: ${STACKS[theme.fonts.display]};`,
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
    ],
    "\n",
  );
};

/** @hime5 plover.theme-css.font-files */
const FONT_FILES: Readonly<Record<FontName, readonly string[]>> = {
  system: [],
  "noto-sans-jp": ["@fontsource-variable/noto-sans-jp"],
  "zen-kaku-gothic-new": [
    "@fontsource/zen-kaku-gothic-new/400.css",
    "@fontsource/zen-kaku-gothic-new/700.css",
  ],
  "biz-udpgothic": ["@fontsource/biz-udpgothic/400.css", "@fontsource/biz-udpgothic/700.css"],
  "m-plus-rounded-1c": [
    "@fontsource/m-plus-rounded-1c/400.css",
    "@fontsource/m-plus-rounded-1c/700.css",
    "@fontsource/m-plus-rounded-1c/800.css",
  ],
  "shippori-mincho-b1": [
    "@fontsource/shippori-mincho-b1/400.css",
    "@fontsource/shippori-mincho-b1/700.css",
  ],
  "dela-gothic-one": ["@fontsource/dela-gothic-one/400.css"],
  dotgothic16: ["@fontsource/dotgothic16/400.css"],
  "ibm-plex-mono": ["@fontsource/ibm-plex-mono/400.css", "@fontsource/ibm-plex-mono/700.css"],
  "roboto-flex": ["@fontsource-variable/roboto-flex/standard.css"],
};

/** @internal */
export const fontPackages = (theme: Theme): readonly string[] =>
  pipe(
    [theme.fonts.body, theme.fonts.display, theme.fonts.mono],
    Arr.dedupe,
    Arr.flatMap((name) => FONT_FILES[name]),
  );

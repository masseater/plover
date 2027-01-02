import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { contrastOf } from "#/oklch-color/index.ts";
import type { OklchColor } from "#/oklch-color/index.ts";

import { PAIRED_TOKENS } from "./define-theme.ts";
import type { Mode, SemanticPalette, Theme, TonePair } from "./define-theme.ts";

/**
 * @hime5 plover.theme.minimum-contrast
 * @internal
 */
export const MINIMUM = { text: 4.5, boundary: 3 } as const;

/** @hime5 plover.theme.ratio-digits */
const DIGITS = 2;

/** @hime5 plover.theme.contrast-pair */
interface ContrastPair {
  readonly name: string;
  readonly front: OklchColor;
  readonly back: OklchColor;
  readonly minimum: number;
}

const tonePairs = (
  name: string,
  tone: TonePair,
  page: SemanticPalette,
): readonly ContrastPair[] => [
  { name: `${name} text`, front: tone.foreground, back: tone.surface, minimum: MINIMUM.text },
  ...pipe(
    Option.fromUndefinedOr(tone.border),
    Option.map((border) => ({
      name: `${name} border`,
      front: border,
      back: tone.surface,
      minimum: MINIMUM.boundary,
    })),
    Option.toArray,
  ),
  ...pipe(
    Option.fromUndefinedOr(tone.text),
    Option.map((text) => [
      { name: `${name} as text`, front: text, back: page.background, minimum: MINIMUM.text },
      {
        name: `${name} as text on card`,
        front: text,
        back: page.card.surface,
        minimum: MINIMUM.text,
      },
    ]),
    Option.getOrElse(() => []),
  ),
];

const palettePairs = (palette: SemanticPalette): readonly ContrastPair[] => [
  {
    name: "foreground",
    front: palette.foreground,
    back: palette.background,
    minimum: MINIMUM.text,
  },
  {
    name: "muted text",
    front: palette.muted.foreground,
    back: palette.background,
    minimum: MINIMUM.text,
  },
  { name: "input", front: palette.input, back: palette.background, minimum: MINIMUM.boundary },
  { name: "ring", front: palette.ring, back: palette.background, minimum: MINIMUM.boundary },
  {
    name: "ring on card",
    front: palette.ring,
    back: palette.card.surface,
    minimum: MINIMUM.boundary,
  },
  ...pipe(
    PAIRED_TOKENS,
    Arr.flatMap((token) => tonePairs(token, palette[token], palette)),
  ),
];

const modePairs = (theme: Theme, mode: Mode, palette: SemanticPalette): readonly ContrastPair[] => [
  ...palettePairs(palette),
  ...pipe(
    Rec.toEntries(theme.tones),
    Arr.flatMap(([name, modes]) =>
      pipe(
        Option.fromUndefinedOr(modes[mode]),
        Option.map((tone) => tonePairs(`tone ${name}`, tone, palette)),
        Option.getOrElse(() => []),
      ),
    ),
  ),
  ...pipe(
    Rec.toEntries(theme.series),
    Arr.flatMap(([name, modes]) =>
      pipe(
        Option.fromUndefinedOr(modes[mode]),
        Option.map((color) => [
          {
            name: `series ${name}`,
            front: color,
            back: palette.background,
            minimum: MINIMUM.boundary,
          },
          {
            name: `series ${name} on card`,
            front: color,
            back: palette.card.surface,
            minimum: MINIMUM.boundary,
          },
        ]),
        Option.getOrElse(() => []),
      ),
    ),
  ),
];

const shown = (theme: Theme): readonly (readonly [Mode, SemanticPalette])[] => [
  ...pipe(
    Option.fromUndefinedOr(theme.light),
    Option.map((palette) => ["light", palette] as const),
    Option.toArray,
  ),
  ...pipe(
    Option.fromUndefinedOr(theme.dark),
    Option.map((palette) => ["dark", palette] as const),
    Option.toArray,
  ),
];

/** @internal */
export const contrastProblems = (theme: Theme): readonly string[] =>
  pipe(
    shown(theme),
    Arr.flatMap(([mode, palette]) =>
      pipe(
        modePairs(theme, mode, palette),
        Arr.map((pair) => ({ pair, ratio: contrastOf(pair.front, pair.back) })),
        Arr.filter(({ pair, ratio }) => ratio < pair.minimum),
        Arr.map(
          ({ pair, ratio }) =>
            `${mode} ${pair.name}: ${ratio.toFixed(DIGITS)}:1, below ${pair.minimum}:1`,
        ),
      ),
    ),
  );

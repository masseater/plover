import { oklch } from "#/oklch-color/index.ts";

import { defineTheme } from "./define-theme.ts";
import type { SemanticPalette, Theme } from "./define-theme.ts";

/**
 * @hime5 plover.theme.seed
 * @stability experimental
 */
export interface Seed {
  readonly primaryHue: number;
  readonly neutralHue?: number | undefined;
}

/** @hime5 plover.theme.status-hues */
const HUE = { destructive: 25, warning: 85, success: 150 } as const;

/** @hime5 plover.theme.seed-lightness */
const LIGHT = {
  paper: 0.99,
  card: 1,
  ink: 0.2,
  primary: 0.45,
  soft: 0.95,
  quiet: 0.45,
  accent: 0.93,
  accentInk: 0.3,
  danger: 0.5,
  caution: 0.85,
  cautionInk: 0.25,
  good: 0.45,
  border: 0.9,
  input: 0.55,
  ring: 0.5,
  text: 0.42,
} as const;

/** @hime5 plover.theme.seed-darkness */
const DARK = {
  paper: 0.18,
  card: 0.22,
  ink: 0.96,
  primary: 0.75,
  primaryInk: 0.18,
  soft: 0.3,
  quiet: 0.75,
  muted: 0.28,
  accent: 0.32,
  danger: 0.7,
  caution: 0.82,
  cautionInk: 0.2,
  good: 0.75,
  border: 0.32,
  input: 0.6,
  ring: 0.72,
  text: 0.8,
} as const;

/** @hime5 plover.theme.seed-chroma */
const CHROMA = { none: 0, faint: 0.005, low: 0.02, mid: 0.05, high: 0.13, vivid: 0.17 } as const;

const lightPalette = (primary: number, neutral: number): SemanticPalette => {
  const ink = oklch(LIGHT.ink, CHROMA.low, neutral);
  const paper = oklch(LIGHT.paper, CHROMA.faint, neutral);
  const card = { surface: oklch(LIGHT.card, CHROMA.none, neutral), foreground: ink };
  return {
    background: paper,
    foreground: ink,
    card,
    popover: card,
    primary: {
      surface: oklch(LIGHT.primary, CHROMA.high, primary),
      foreground: paper,
      text: oklch(LIGHT.primary, CHROMA.high, primary),
    },
    secondary: { surface: oklch(LIGHT.soft, CHROMA.low, neutral), foreground: ink },
    muted: {
      surface: oklch(LIGHT.soft, CHROMA.low, neutral),
      foreground: oklch(LIGHT.quiet, CHROMA.low, neutral),
    },
    accent: {
      surface: oklch(LIGHT.accent, CHROMA.mid, primary),
      foreground: oklch(LIGHT.accentInk, CHROMA.high, primary),
    },
    destructive: {
      surface: oklch(LIGHT.danger, CHROMA.vivid, HUE.destructive),
      foreground: paper,
      text: oklch(LIGHT.text, CHROMA.vivid, HUE.destructive),
    },
    warning: {
      surface: oklch(LIGHT.caution, CHROMA.high, HUE.warning),
      foreground: oklch(LIGHT.cautionInk, CHROMA.mid, HUE.warning),
      text: oklch(LIGHT.text, CHROMA.high, HUE.warning),
    },
    success: {
      surface: oklch(LIGHT.good, CHROMA.high, HUE.success),
      foreground: paper,
      text: oklch(LIGHT.text, CHROMA.high, HUE.success),
    },
    border: oklch(LIGHT.border, CHROMA.low, neutral),
    input: oklch(LIGHT.input, CHROMA.low, neutral),
    ring: oklch(LIGHT.ring, CHROMA.high, primary),
  };
};

const darkPalette = (primary: number, neutral: number): SemanticPalette => {
  const ink = oklch(DARK.ink, CHROMA.faint, neutral);
  const paper = oklch(DARK.paper, CHROMA.low, neutral);
  const shade = oklch(DARK.primaryInk, CHROMA.low, neutral);
  const card = { surface: oklch(DARK.card, CHROMA.low, neutral), foreground: ink };
  return {
    background: paper,
    foreground: ink,
    card,
    popover: card,
    primary: {
      surface: oklch(DARK.primary, CHROMA.high, primary),
      foreground: shade,
      text: oklch(DARK.text, CHROMA.high, primary),
    },
    secondary: { surface: oklch(DARK.soft, CHROMA.low, neutral), foreground: ink },
    muted: {
      surface: oklch(DARK.muted, CHROMA.low, neutral),
      foreground: oklch(DARK.quiet, CHROMA.low, neutral),
    },
    accent: { surface: oklch(DARK.accent, CHROMA.mid, primary), foreground: ink },
    destructive: {
      surface: oklch(DARK.danger, CHROMA.vivid, HUE.destructive),
      foreground: shade,
      text: oklch(DARK.text, CHROMA.vivid, HUE.destructive),
    },
    warning: {
      surface: oklch(DARK.caution, CHROMA.high, HUE.warning),
      foreground: oklch(DARK.cautionInk, CHROMA.mid, HUE.warning),
      text: oklch(DARK.text, CHROMA.high, HUE.warning),
    },
    success: {
      surface: oklch(DARK.good, CHROMA.high, HUE.success),
      foreground: shade,
      text: oklch(DARK.text, CHROMA.high, HUE.success),
    },
    border: oklch(DARK.border, CHROMA.low, neutral),
    input: oklch(DARK.input, CHROMA.low, neutral),
    ring: oklch(DARK.ring, CHROMA.high, primary),
  };
};

/** @stability experimental */
export const palettesFromSeed = (
  seed: Seed,
): { readonly light: SemanticPalette; readonly dark: SemanticPalette } => {
  const neutral = seed.neutralHue ?? seed.primaryHue;
  return {
    light: lightPalette(seed.primaryHue, neutral),
    dark: darkPalette(seed.primaryHue, neutral),
  };
};

/** @hime5 plover.theme.default-hue */
const DEFAULT_HUE = 260;

/** @stability experimental */
export const themeFromSeed = (seed: Seed): Theme<never, never> =>
  defineTheme({ colorScheme: "light dark", ...palettesFromSeed(seed) });

/** @hime5 plover.seed.default-theme */
const DEFAULT_THEME: Theme<never, never> = themeFromSeed({ primaryHue: DEFAULT_HUE });

/** @stability experimental */
export const defaultTheme = (): typeof DEFAULT_THEME => DEFAULT_THEME;

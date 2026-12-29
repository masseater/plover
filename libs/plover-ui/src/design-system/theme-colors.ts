import { MODES } from "@r_masseater/plover-theme/define-theme";
import type { Mode } from "@r_masseater/plover-theme/define-theme";
import { Array as Arr, Record as Rec, String as Str, pipe } from "effect";

/**
 * @hime5 plover.design-system.theme-colors.names
 * @stability experimental
 */
export const THEME_COLOR_NAMES = {
  bg: "--ds-bg",
  fg: "--ds-fg",
  border: "--ds-border",
  input: "--ds-input",
  ring: "--ds-ring",
  card: "--ds-card",
  "card-fg": "--ds-card-fg",
  muted: "--ds-muted",
  "muted-fg": "--ds-muted-fg",
  primary: "--ds-primary",
  "primary-fg": "--ds-primary-fg",
  secondary: "--ds-secondary",
  "secondary-fg": "--ds-secondary-fg",
  accent: "--ds-accent",
  "accent-fg": "--ds-accent-fg",
} as const;

/** @stability experimental */
export type ThemeColorName = keyof typeof THEME_COLOR_NAMES;

/**
 * @hime5 plover.design-system.theme-colors
 * @stability experimental
 */
export interface ThemeColors {
  readonly colors: Readonly<Record<ThemeColorName, string>>;
  readonly scheme: Mode;
  readonly mono: string;
  readonly body: string;
}

/** @hime5 plover.design-system.theme-colors.probe */
const PROBE = "outline-color";

const schemeOf = (node: Element): Mode => {
  const [light, dark] = MODES;
  const declared = getComputedStyle(node).colorScheme;
  const words = Str.split(" ")(declared);
  if (Arr.contains(words, dark) && !Arr.contains(words, light)) {
    return dark;
  }
  if (Arr.contains(words, dark) && globalThis.matchMedia("(prefers-color-scheme: dark)").matches) {
    return dark;
  }
  return light;
};

/** @stability experimental */
export const themeColors = (node: HTMLElement): ThemeColors => {
  const { style } = node;
  const kept = style.getPropertyValue(PROBE);
  const colors = pipe(
    THEME_COLOR_NAMES,
    Rec.map((variable) => {
      style.setProperty(PROBE, `var(${variable})`);
      return getComputedStyle(node).outlineColor;
    }),
  );
  style.setProperty(PROBE, kept);
  const computed = getComputedStyle(node);
  return {
    colors,
    scheme: schemeOf(node),
    mono: pipe(computed.getPropertyValue("--ds-font-mono"), Str.trim),
    body: pipe(computed.getPropertyValue("--ds-font-body"), Str.trim),
  };
};

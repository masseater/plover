import { defineTheme, palettesFromSeed } from "@r_masseater/plover/theme";
import type { defaultTheme, oklch } from "@r_masseater/plover/theme";

type HeadingWeight = ReturnType<typeof defaultTheme>["headingWeight"];

type OklchColor = ReturnType<typeof oklch>;

type TonePair = ReturnType<typeof palettesFromSeed>["light"]["card"];

/** @hime5 cloudflare-site.path-site-theme.hue */
const HUE = 286;

/** @hime5 cloudflare-site.path-site-theme.backdrop */
const BACKDROP = {
  base: { lightness: 1, chroma: 0, hue: 0 },
  sky: { lightness: 0.932, chroma: 0.032, hue: 255.6 },
  pink: { lightness: 0.899, chroma: 0.061, hue: 343.2 },
  amber: { lightness: 0.962, chroma: 0.059, hue: 95.6 },
  indigo: { lightness: 0.87, chroma: 0.065, hue: 274 },
  mint: { lightness: 0.95, chroma: 0.052, hue: 163.1 },
} as const;

/** @hime5 cloudflare-site.path-site-theme.spec */
const SPEC = {
  colorScheme: "light",
  light: palettesFromSeed({ primaryHue: HUE, neutralHue: HUE }).light,
  fonts: { display: "roboto-flex" },
  backdrop: [
    BACKDROP.base,
    BACKDROP.sky,
    BACKDROP.pink,
    BACKDROP.amber,
    BACKDROP.indigo,
    BACKDROP.mint,
  ],
} as const;

/** @hime5 cloudflare-site.path-site-theme.path-site-theme */
const PATH_SITE_THEME: ReturnType<typeof defineTheme<"light">> = defineTheme(SPEC);

/** @stability experimental */
export const pathSiteTheme = (): typeof PATH_SITE_THEME => PATH_SITE_THEME;

/** @stability experimental */
export const pathSiteThemeWith = <
  const Tones extends string = never,
  const Series extends string = never,
>(
  extra: Readonly<{
    tones?: Readonly<Record<Tones, Readonly<{ light: TonePair }>>>;
    series?: Readonly<Record<Series, Readonly<{ light: OklchColor }>>>;
    headingWeight?: HeadingWeight;
  }>,
): ReturnType<typeof defineTheme<"light", Tones, Series>> => defineTheme({ ...SPEC, ...extra });

import { Record as Rec } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { contrastOf } from "#/oklch-color/index.ts";
import type { OklchColor } from "#/oklch-color/index.ts";

import { contrastProblems } from "./contrast.ts";
import { defineTheme } from "./define-theme.ts";
import { defaultTheme, palettesFromSeed, themeFromSeed } from "./seed.ts";

/** @hime5 plover.contrast.test.black */
const BLACK: OklchColor = { lightness: 0, chroma: 0, hue: 0 };

/** @hime5 plover.contrast.test.white */
const WHITE: OklchColor = { lightness: 1, chroma: 0, hue: 0 };

/** @hime5 plover.contrast.test.olive */
const OLIVE: OklchColor = { lightness: 0.6, chroma: 0.1, hue: 120 };

/** @hime5 plover.contrast.test.pale */
const PALE: OklchColor = { lightness: 0.97, chroma: 0.01, hue: 120 };

/** @hime5 plover.contrast.test.light-grey */
const LIGHT_GREY: OklchColor = { lightness: 0.8, chroma: 0, hue: 0 };

/** @hime5 plover.contrast.test.ratio */
const RATIO = { blackOnWhite: 21, same: 1, digits: 1, exact: 5 } as const;

/** @hime5 plover.contrast.test.hues */
const HUES = Rec.values({
  red: 0,
  orange: 25,
  yellow: 85,
  green: 150,
  cyan: 200,
  blue: 260,
  pink: 320,
});

/** @hime5 plover.contrast.test.blue */
const BLUE = 260;

describe("contrastOf", () => {
  it("gives 21:1 for black on white", () => {
    expect(contrastOf(BLACK, WHITE)).toBeCloseTo(RATIO.blackOnWhite, RATIO.digits);
  });

  it("gives 1:1 for a color on itself", () => {
    expect(contrastOf(OLIVE, OLIVE)).toBeCloseTo(RATIO.same, RATIO.exact);
  });
});

describe("contrastProblems", () => {
  it.each(HUES)("passes the seeded palettes of hue %i", (hue) => {
    expect(contrastProblems(themeFromSeed({ primaryHue: hue }))).toStrictEqual([]);
  });

  it("passes the default theme", () => {
    expect(contrastProblems(defaultTheme())).toStrictEqual([]);
  });

  it("names a pair of text below 4.5:1 with its ratio", () => {
    const { light } = palettesFromSeed({ primaryHue: BLUE });
    const theme = defineTheme({
      colorScheme: "light",
      light: { ...light, foreground: LIGHT_GREY },
    });

    expect(contrastProblems(theme)).toStrictEqual([
      expect.stringMatching(/^light foreground: \d\.\d\d:1, below 4\.5:1$/u),
    ]);
  });

  it("checks tones and series of each scheme", () => {
    const { light, dark } = palettesFromSeed({ primaryHue: BLUE });
    const theme = defineTheme({
      colorScheme: "light dark",
      light,
      dark,
      tones: { income: { light: { surface: PALE, foreground: PALE }, dark: dark.success } },
      series: { first: { light: PALE, dark: dark.primary.surface } },
    });

    expect(contrastProblems(theme)).toStrictEqual([
      expect.stringContaining("light tone income text:"),
      expect.stringContaining("light series first:"),
      expect.stringContaining("light series first on card:"),
    ]);
  });
});

import { expect, test } from "vite-plus/test";

import { defineTheme, palettesFromSeed } from "#/define-theme/index.ts";
import { cssOf } from "#/oklch-color/index.ts";

import { themeVariables } from "./theme-css.ts";

const { light, dark } = palettesFromSeed({ primaryHue: 260 });

/** @hime5 plover.theme-css.test.white */
const WHITE = { lightness: 1, chroma: 0, hue: 0 };

/** @hime5 plover.theme-css.test.black */
const BLACK = { lightness: 0, chroma: 0, hue: 0 };

/** @hime5 plover.theme-css.test.black-on-white */
const BLACK_ON_WHITE = { surface: BLACK, foreground: WHITE };

test("a tone that writes its text only for dark keeps the text of the theme in light", () => {
  const theme = defineTheme({
    colorScheme: "light dark",
    light,
    dark,
    tones: {
      calm: { light: BLACK_ON_WHITE, dark: { ...BLACK_ON_WHITE, text: WHITE, border: WHITE } },
    },
  });

  const css = themeVariables(theme);

  expect(css).toContain(`--ds-tone-calm-text: light-dark(var(--ds-fg), ${cssOf(WHITE)});`);

  expect(css).toContain(`--ds-tone-calm-border: light-dark(var(--ds-border), ${cssOf(WHITE)});`);
});

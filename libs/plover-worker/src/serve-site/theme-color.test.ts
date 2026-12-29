import { defineTheme, palettesFromSeed } from "@r_masseater/plover-theme/define-theme";
import { expect, test } from "vite-plus/test";

import { withThemeColor } from "./theme-color.ts";

/** @hime5 plover.theme-color.test.template */
const TEMPLATE = "<head></head>";

const { light, dark } = palettesFromSeed({ primaryHue: 260 });

test("each color scheme gives the browser its own background, and a single one gives it always", () => {
  const both = withThemeColor(defineTheme({ colorScheme: "light dark", light, dark }), TEMPLATE);
  const one = withThemeColor(defineTheme({ colorScheme: "dark", dark }), TEMPLATE);

  expect({ both, one }).toMatchInlineSnapshot(`
    {
      "both": "<head><meta name="theme-color" media="(prefers-color-scheme: light)" content="oklch(99.00% 0.0050 260.00)" /><meta name="theme-color" media="(prefers-color-scheme: dark)" content="oklch(18.00% 0.0200 260.00)" /></head>",
      "one": "<head><meta name="theme-color" content="oklch(18.00% 0.0200 260.00)" /></head>",
    }
  `);
});

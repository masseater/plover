import { defineTheme, palettesFromSeed } from "#/theme.ts";

/** @hime5 plover.broken-acts.theme.hue */
const HUE = 260;

/**
 * @hime5 plover.broken-acts.theme.theme
 * @stability experimental
 */
export const theme = defineTheme({
  colorScheme: "light dark",
  ...palettesFromSeed({ primaryHue: HUE }),
  fonts: { body: "noto-sans-jp", display: "noto-sans-jp" },
});

import { defineTheme, palettesFromSeed } from "@r_masseater/plover/theme";

/** @hime5 plover-todo.theme.hue */
const HUE = 260;

/**
 * @hime5 plover-todo.theme.theme
 * @stability experimental
 */
export const theme = defineTheme({
  colorScheme: "light dark",
  ...palettesFromSeed({ primaryHue: HUE }),
  fonts: { body: "noto-sans-jp", display: "noto-sans-jp" },
});

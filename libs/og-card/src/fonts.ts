import { Effect } from "effect";
import type { Font } from "satori";

/** @hime5 og-card.fonts.bold */
export const BOLD = 700;

export const boldWeight = (): typeof BOLD => BOLD;

/** @hime5 og-card.fonts.regular */
export const REGULAR = 400;

/** @hime5 og-card.fonts.latin */
export const LATIN = "Noto Sans JP Latin";

export const latinFont = (): typeof LATIN => LATIN;

/** @hime5 og-card.fonts.japanese */
export const JAPANESE = "Noto Sans JP";

export const japaneseFont = (): typeof JAPANESE => JAPANESE;

/** @hime5 og-card.fonts.serif-latin */
export const SERIF_LATIN = "Noto Serif JP Latin";

/** @hime5 og-card.fonts.serif-japanese */
export const SERIF_JAPANESE = "Noto Serif JP";

/** @hime5 og-card.fonts.font-file */
export type FontFile = Readonly<{
  name: string;
  weight: typeof BOLD | typeof REGULAR;
  url: string;
}>;

/** @hime5 og-card.fonts.sans-font-files */
const SANS_FONT_FILES: readonly FontFile[] = [
  {
    name: LATIN,
    weight: BOLD,
    url: import.meta.resolve("@fontsource/noto-sans-jp/files/noto-sans-jp-latin-700-normal.woff2"),
  },
  {
    name: JAPANESE,
    weight: BOLD,
    url: import.meta
      .resolve("@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-700-normal.woff2"),
  },
  {
    name: LATIN,
    weight: REGULAR,
    url: import.meta.resolve("@fontsource/noto-sans-jp/files/noto-sans-jp-latin-400-normal.woff2"),
  },
  {
    name: JAPANESE,
    weight: REGULAR,
    url: import.meta
      .resolve("@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-400-normal.woff2"),
  },
];

export const sansFontFiles = (): typeof SANS_FONT_FILES => SANS_FONT_FILES;

/** @hime5 og-card.fonts.serif-font-files */
export const serifFontFiles: readonly FontFile[] = [
  {
    name: SERIF_LATIN,
    weight: BOLD,
    url: import.meta
      .resolve("@fontsource/noto-serif-jp/files/noto-serif-jp-latin-700-normal.woff2"),
  },
  {
    name: SERIF_JAPANESE,
    weight: BOLD,
    url: import.meta
      .resolve("@fontsource/noto-serif-jp/files/noto-serif-jp-japanese-700-normal.woff2"),
  },
  {
    name: SERIF_LATIN,
    weight: REGULAR,
    url: import.meta
      .resolve("@fontsource/noto-serif-jp/files/noto-serif-jp-latin-400-normal.woff2"),
  },
  {
    name: SERIF_JAPANESE,
    weight: REGULAR,
    url: import.meta
      .resolve("@fontsource/noto-serif-jp/files/noto-serif-jp-japanese-400-normal.woff2"),
  },
];

/** @hime5 og-card.fonts.font-source */
export type FontSource = Readonly<{
  files: readonly FontFile[];
  readFile: (path: string) => Promise<Uint8Array>;
}>;

export const loadFonts = ({ files, readFile }: FontSource): Effect.Effect<readonly Font[]> =>
  Effect.forEach(
    files,
    ({ name, weight, url }) =>
      Effect.promise(() => readFile(decodeURIComponent(new URL(url).pathname))).pipe(
        Effect.map((bytes) => ({
          name,
          data: new Uint8Array(bytes).buffer,
          weight,
          style: "normal" as const,
        })),
      ),
    { concurrency: 1 },
  );

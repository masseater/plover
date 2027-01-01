import { createFontStack } from "@capsizecss/core";
import { entireMetricsCollection } from "@capsizecss/metrics/entireMetricsCollection";
import { Array as Arr, Option, pipe } from "effect";

import type { FontChoice, FontName, Theme } from "#/define-theme/index.ts";

/** @hime5 plover.font-stacks.web-font */
interface WebFont {
  readonly family: string;
  readonly metrics: Metrics;
  readonly fallback: Metrics;
  readonly generic: string;
}

/** @hime5 plover.font-stacks.metrics */
type Metrics =
  | "notoSansJP"
  | "zenKakuGothicNew"
  | "zenMaruGothic"
  | "bIZUDPGothic"
  | "mPLUSRounded1c"
  | "shipporiMinchoB1"
  | "delaGothicOne"
  | "dotGothic16"
  | "iBMPlexMono"
  | "jetBrainsMono"
  | "robotoFlex"
  | "cantarell"
  | "barlowCondensed"
  | "arial"
  | "timesNewRoman"
  | "courierNew";

/** @hime5 plover.font-stacks.sans */
const SANS = "system-ui, sans-serif";

/** @hime5 plover.font-stacks.web-fonts */
const WEB_FONTS: Readonly<Record<Exclude<FontName, "system">, WebFont>> = {
  "noto-sans-jp": {
    family: "Noto Sans JP Variable",
    metrics: "notoSansJP",
    fallback: "arial",
    generic: SANS,
  },
  "zen-kaku-gothic-new": {
    family: "Zen Kaku Gothic New",
    metrics: "zenKakuGothicNew",
    fallback: "arial",
    generic: SANS,
  },
  "zen-maru-gothic": {
    family: "Zen Maru Gothic",
    metrics: "zenMaruGothic",
    fallback: "arial",
    generic: SANS,
  },
  "biz-udpgothic": {
    family: "BIZ UDPGothic",
    metrics: "bIZUDPGothic",
    fallback: "arial",
    generic: SANS,
  },
  "m-plus-rounded-1c": {
    family: "M PLUS Rounded 1c",
    metrics: "mPLUSRounded1c",
    fallback: "arial",
    generic: SANS,
  },
  "shippori-mincho-b1": {
    family: "Shippori Mincho B1",
    metrics: "shipporiMinchoB1",
    fallback: "timesNewRoman",
    generic: "ui-serif, serif",
  },
  "dela-gothic-one": {
    family: "Dela Gothic One",
    metrics: "delaGothicOne",
    fallback: "arial",
    generic: SANS,
  },
  dotgothic16: { family: "DotGothic16", metrics: "dotGothic16", fallback: "arial", generic: SANS },
  "ibm-plex-mono": {
    family: "IBM Plex Mono",
    metrics: "iBMPlexMono",
    fallback: "courierNew",
    generic: "ui-monospace, monospace",
  },
  "jetbrains-mono": {
    family: "JetBrains Mono",
    metrics: "jetBrainsMono",
    fallback: "courierNew",
    generic: "ui-monospace, monospace",
  },
  "roboto-flex": {
    family: "Roboto Flex Variable",
    metrics: "robotoFlex",
    fallback: "arial",
    generic: SANS,
  },
  yakuhanjps: {
    family: "YakuHanJPs",
    metrics: "notoSansJP",
    fallback: "arial",
    generic: SANS,
  },
  cantarell: { family: "Cantarell", metrics: "cantarell", fallback: "arial", generic: SANS },
  "barlow-condensed": {
    family: "Barlow Condensed",
    metrics: "barlowCondensed",
    fallback: "arial",
    generic: SANS,
  },
};

const fallbackFaceOf = ({ family, metrics, fallback }: WebFont): string =>
  createFontStack([
    { ...entireMetricsCollection[metrics], familyName: family },
    entireMetricsCollection[fallback],
  ]).fontFaces;

const webFontOf = (name: FontName): Option.Option<WebFont> => {
  if (name === "system") {
    return Option.none();
  }
  return Option.some(WEB_FONTS[name]);
};

/**
 * @hime5 plover.font-stacks.known-suffix
 * @internal
 */
export const KNOWN_SUFFIX = " Known";

/** @internal */
export const knownFamilyOf = (name: FontName): Option.Option<string> =>
  webFontOf(name).pipe(Option.map(({ family }) => `${family}${KNOWN_SUFFIX}`));

/** @internal */
export const namesIn: (choice: FontChoice) => readonly FontName[] = Arr.ensure;

/** @internal */
export const fontStackOf = (choice: FontChoice, generic: string = SANS): string => {
  const fonts = pipe(namesIn(choice), Arr.map(webFontOf), Arr.getSomes);
  const last = pipe(
    Arr.last(namesIn(choice)),
    Option.flatMap(webFontOf),
    Option.match({ onNone: () => generic, onSome: (font) => font.generic }),
  );
  return pipe(
    [
      ...pipe(
        fonts,
        Arr.flatMap(({ family }) => [`"${family}${KNOWN_SUFFIX}"`, `"${family}"`]),
      ),
      ...pipe(
        fonts,
        Arr.map(({ family }) => `"${family} Fallback"`),
      ),
      last,
    ],
    Arr.join(", "),
  );
};

/** @internal */
export const fontsOf = ({ fonts }: Theme): readonly FontName[] =>
  pipe([fonts.body, fonts.display, fonts.mono], Arr.flatMap(namesIn), Arr.dedupe);

/** @internal */
export const fallbackFaces = (theme: Theme): readonly string[] =>
  pipe(
    fontsOf(theme),
    Arr.flatMap((name) => Option.toArray(webFontOf(name))),
    Arr.map(fallbackFaceOf),
  );

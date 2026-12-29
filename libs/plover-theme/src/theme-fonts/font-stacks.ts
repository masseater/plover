import { createFontStack } from "@capsizecss/core";
import { entireMetricsCollection } from "@capsizecss/metrics/entireMetricsCollection";
import { Array as Arr, Option, pipe } from "effect";

import type { FontName, Theme } from "#/define-theme/index.ts";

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
  | "arial"
  | "timesNewRoman"
  | "courierNew";

/** @hime5 plover.font-stacks.stack */
interface Stack {
  readonly fontFamily: string;
  readonly fontFaces: string;
}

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
};

const stackOf = ({ family, metrics, fallback }: WebFont): Stack =>
  createFontStack([
    { ...entireMetricsCollection[metrics], familyName: family },
    entireMetricsCollection[fallback],
  ]);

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
export const fontStackOf = (name: FontName): string =>
  Option.match(webFontOf(name), {
    onNone: () => SANS,
    onSome: (font) =>
      `"${font.family}${KNOWN_SUFFIX}", ${stackOf(font).fontFamily}, ${font.generic}`,
  });

/** @internal */
export const fallbackFaces = (theme: Theme): readonly string[] =>
  pipe(
    [theme.fonts.body, theme.fonts.display, theme.fonts.mono],
    Arr.dedupe,
    Arr.flatMap((name) => Option.toArray(webFontOf(name))),
    Arr.map((font) => stackOf(font).fontFaces),
  );

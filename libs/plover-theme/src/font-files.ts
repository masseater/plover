import { Array as Arr, Option, pipe } from "effect";

import { HEADING_WEIGHTS } from "./define-theme.ts";
import type { FontName, Theme } from "./define-theme.ts";
import { knownFamilyOf } from "./font-stacks.ts";

/** @hime5 plover.font-files.source */
interface FontSource {
  readonly weight: string;
  readonly files: readonly string[];
}

/** @hime5 plover.font-files.files */
interface FontFiles {
  readonly packages: readonly string[];
  readonly slices: readonly string[];
  readonly sources: readonly FontSource[];
}

/**
 * @hime5 plover.font-files.known-face
 * @internal
 */
export interface KnownFace extends FontSource {
  readonly name: FontName;
  readonly family: string;
}

const wholeOf =
  (name: string, file: string) =>
  (weight: string, style: string): FontSource => ({
    weight,
    files: [`@expo-google-fonts/${name}/${weight}${style}/${file}_${weight}${style}.ttf`],
  });

/** @hime5 plover.font-files.noto-sans-jp */
const notoSansJp = wholeOf("noto-sans-jp", "NotoSansJP");

/** @hime5 plover.font-files.zen-kaku-gothic-new */
const zenKakuGothicNew = wholeOf("zen-kaku-gothic-new", "ZenKakuGothicNew");

/** @hime5 plover.font-files.zen-maru-gothic */
const zenMaruGothic = wholeOf("zen-maru-gothic", "ZenMaruGothic");

/** @hime5 plover.font-files.biz-udpgothic */
const bizUdpgothic = wholeOf("biz-udpgothic", "BIZUDPGothic");

/** @hime5 plover.font-files.m-plus-rounded-1c */
const mPlusRounded1c = wholeOf("m-plus-rounded-1c", "MPLUSRounded1c");

/** @hime5 plover.font-files.shippori-mincho-b1 */
const shipporiMinchoB1 = wholeOf("shippori-mincho-b1", "ShipporiMinchoB1");

/** @hime5 plover.font-files.ibm-plex-mono */
const ibmPlexMono = wholeOf("ibm-plex-mono", "IBMPlexMono");

/** @hime5 plover.font-files.jetbrains-mono */
const jetbrainsMono = wholeOf("jetbrains-mono", "JetBrainsMono");

/** @hime5 plover.font-files.roboto-flex-alphabets */
const ROBOTO_FLEX_ALPHABETS = [
  "latin",
  "latin-ext",
  "vietnamese",
  "greek",
  "cyrillic",
  "cyrillic-ext",
] as const;

/** @hime5 plover.font-files.by-name */
const FONT_FILES: Readonly<Record<FontName, FontFiles>> = {
  system: { packages: [], slices: [], sources: [] },
  "noto-sans-jp": {
    packages: ["@fontsource-variable/noto-sans-jp", "@expo-google-fonts/noto-sans-jp"],
    slices: ["@fontsource-variable/noto-sans-jp/index.css"],
    sources: [
      notoSansJp("300", "Light"),
      notoSansJp("400", "Regular"),
      notoSansJp("500", "Medium"),
      notoSansJp("600", "SemiBold"),
      notoSansJp("700", "Bold"),
    ],
  },
  "zen-kaku-gothic-new": {
    packages: ["@fontsource/zen-kaku-gothic-new", "@expo-google-fonts/zen-kaku-gothic-new"],
    slices: ["@fontsource/zen-kaku-gothic-new/400.css", "@fontsource/zen-kaku-gothic-new/700.css"],
    sources: [zenKakuGothicNew("400", "Regular"), zenKakuGothicNew("700", "Bold")],
  },
  "zen-maru-gothic": {
    packages: ["@fontsource/zen-maru-gothic", "@expo-google-fonts/zen-maru-gothic"],
    slices: ["@fontsource/zen-maru-gothic/400.css", "@fontsource/zen-maru-gothic/700.css"],
    sources: [zenMaruGothic("400", "Regular"), zenMaruGothic("700", "Bold")],
  },
  "biz-udpgothic": {
    packages: ["@fontsource/biz-udpgothic", "@expo-google-fonts/biz-udpgothic"],
    slices: ["@fontsource/biz-udpgothic/400.css", "@fontsource/biz-udpgothic/700.css"],
    sources: [bizUdpgothic("400", "Regular"), bizUdpgothic("700", "Bold")],
  },
  "m-plus-rounded-1c": {
    packages: ["@fontsource/m-plus-rounded-1c", "@expo-google-fonts/m-plus-rounded-1c"],
    slices: [
      "@fontsource/m-plus-rounded-1c/400.css",
      "@fontsource/m-plus-rounded-1c/700.css",
      "@fontsource/m-plus-rounded-1c/800.css",
    ],
    sources: [
      mPlusRounded1c("400", "Regular"),
      mPlusRounded1c("700", "Bold"),
      mPlusRounded1c("800", "ExtraBold"),
    ],
  },
  "shippori-mincho-b1": {
    packages: ["@fontsource/shippori-mincho-b1", "@expo-google-fonts/shippori-mincho-b1"],
    slices: ["@fontsource/shippori-mincho-b1/400.css", "@fontsource/shippori-mincho-b1/700.css"],
    sources: [shipporiMinchoB1("400", "Regular"), shipporiMinchoB1("700", "Bold")],
  },
  "dela-gothic-one": {
    packages: ["@fontsource/dela-gothic-one", "@expo-google-fonts/dela-gothic-one"],
    slices: ["@fontsource/dela-gothic-one/400.css"],
    sources: [wholeOf("dela-gothic-one", "DelaGothicOne")("400", "Regular")],
  },
  dotgothic16: {
    packages: ["@fontsource/dotgothic16", "@expo-google-fonts/dotgothic16"],
    slices: ["@fontsource/dotgothic16/400.css"],
    sources: [wholeOf("dotgothic16", "DotGothic16")("400", "Regular")],
  },
  "ibm-plex-mono": {
    packages: ["@fontsource/ibm-plex-mono", "@expo-google-fonts/ibm-plex-mono"],
    slices: ["@fontsource/ibm-plex-mono/400.css", "@fontsource/ibm-plex-mono/700.css"],
    sources: [ibmPlexMono("400", "Regular"), ibmPlexMono("700", "Bold")],
  },
  "jetbrains-mono": {
    packages: ["@fontsource/jetbrains-mono", "@expo-google-fonts/jetbrains-mono"],
    slices: ["@fontsource/jetbrains-mono/400.css", "@fontsource/jetbrains-mono/700.css"],
    sources: [jetbrainsMono("400", "Regular"), jetbrainsMono("700", "Bold")],
  },
  "roboto-flex": {
    packages: ["@fontsource-variable/roboto-flex"],
    slices: ["@fontsource-variable/roboto-flex/standard.css"],
    sources: [
      {
        weight: "100 1000",
        files: pipe(
          ROBOTO_FLEX_ALPHABETS,
          Arr.map(
            (alphabet) =>
              `@fontsource-variable/roboto-flex/files/roboto-flex-${alphabet}-standard-normal.woff2`,
          ),
        ),
      },
    ],
  },
};

/** @hime5 plover.font-files.light */
const LIGHT = "300";

const namesOf = ({ fonts }: Theme): readonly FontName[] =>
  Arr.dedupe([fonts.body, fonts.display, fonts.mono]);

/** @internal */
export const fontPackages = (theme: Theme): readonly string[] =>
  pipe(
    namesOf(theme),
    Arr.flatMap((name) => FONT_FILES[name].packages),
  );

/** @internal */
export const fontSlices = (theme: Theme): readonly string[] =>
  pipe(
    namesOf(theme),
    Arr.flatMap((name) => FONT_FILES[name].slices),
  );

/** @internal */
export const knownFaces = (theme: Theme): readonly KnownFace[] =>
  pipe(
    namesOf(theme),
    Arr.flatMap((name) => {
      const { sources } = FONT_FILES[name];
      return pipe(
        Option.toArray(knownFamilyOf(name)),
        Arr.flatMap((family) =>
          pipe(
            sources,
            Arr.map((source) => ({ ...source, name, family })),
          ),
        ),
      );
    }),
    Arr.filter(
      ({ weight }) => weight !== LIGHT || theme.headingWeight === Arr.headNonEmpty(HEADING_WEIGHTS),
    ),
  );

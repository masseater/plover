import { fileURLToPath } from "node:url";

import { defaultTheme } from "@r_masseater/plover-theme/define-theme";
import type { FontName, Theme } from "@r_masseater/plover-theme/define-theme";
import { knownFaces } from "@r_masseater/plover-theme/theme-fonts";
import { Array as Arr, Effect, HashSet, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { nodeServices } from "#/node-services.ts";

import { settingsOf } from "./font-settings.ts";
import { charactersIn, fontOf } from "./font-subset.ts";
import { subsetsOf } from "./known-subsets.ts";
import { charactersOf } from "./known-text.ts";

/** @hime5 plover.known-subsets.test.timeout */
const TIMEOUT = 60_000;

/** @hime5 plover.known-subsets.test.root */
const ROOT = fileURLToPath(new URL("../..", import.meta.url));

/** @hime5 plover.known-subsets.test.web-fonts */
const WEB_FONTS = [
  "noto-sans-jp",
  "zen-kaku-gothic-new",
  "zen-maru-gothic",
  "biz-udpgothic",
  "m-plus-rounded-1c",
  "shippori-mincho-b1",
  "dela-gothic-one",
  "dotgothic16",
  "ibm-plex-mono",
  "jetbrains-mono",
  "roboto-flex",
  "yakuhanjps",
  "cantarell",
  "barlow-condensed",
] as const;

/** @hime5 plover.known-subsets.test.letters */
const LETTERS = "Aa 1";

/** @hime5 plover.known-subsets.test.brackets */
const BRACKETS = "「」（）";

const textFor = (name: FontName): string => {
  if (name === "yakuhanjps") {
    return BRACKETS;
  }
  return LETTERS;
};

/** @hime5 plover.known-subsets.test.kilobytes */
const KILOBYTES = 100_000;

const themeWith = (body: FontName): Theme => {
  const theme = defaultTheme();
  return { ...theme, fonts: { ...theme.fonts, body } };
};

const subsets = (
  name: FontName,
  text: string,
): Effect.Effect<
  readonly Readonly<{ weight: string; bytes: number; covers: string; stretch: string }>[],
  Effect.Error<ReturnType<ReturnType<typeof subsetsOf>>>,
  Effect.Services<ReturnType<ReturnType<typeof subsetsOf>>>
> =>
  Effect.gen(function* made() {
    const characters = charactersOf([text]);
    const subset = subsetsOf({ root: ROOT, settings: settingsOf([]), characters });
    const files = yield* Effect.forEach(knownFaces(themeWith(name)), (face) => subset(face), {
      concurrency: 1,
    });
    return yield* Effect.forEach(
      Arr.flatten(files),
      ({ face, font, stretch }) =>
        fontOf(font).pipe(
          Effect.map((written) => ({
            weight: face.weight,
            bytes: font.length,
            covers: String.fromCodePoint(
              ...HashSet.intersection(characters, charactersIn(written)),
            ),
            stretch,
          })),
        ),
      { concurrency: 1 },
    );
  });

test("every font a theme can pick gives one small file per weight", { timeout: TIMEOUT }, () =>
  Effect.gen(function* every() {
    const small = yield* Effect.forEach(
      WEB_FONTS,
      (name) =>
        subsets(name, textFor(name)).pipe(
          Effect.map((files) => ({
            files:
              files.length ===
              Arr.dedupe(
                pipe(
                  files,
                  Arr.map(({ weight }) => weight),
                ),
              ).length,
            small: pipe(
              files,
              Arr.every(({ bytes }) => bytes < KILOBYTES),
            ),
            whole: pipe(
              files,
              Arr.every(({ covers }) => covers.length === textFor(name).length),
            ),
          })),
        ),
      { concurrency: 1 },
    );

    expect(small).toStrictEqual(
      pipe(
        WEB_FONTS,
        Arr.map(() => ({ files: true, small: true, whole: true })),
      ),
    );
  }).pipe(Effect.provide(nodeServices), Effect.runPromise),
);

test("a subset holds the symbols that the slices keep in other files, and leaves out what the font lacks", () =>
  Effect.gen(function* symbols() {
    const files = yield* subsets("dotgothic16", "→★①龍\u{1F600}");

    expect(
      pipe(
        files,
        Arr.map(({ covers }) => HashSet.fromIterable(covers)),
      ),
    ).toStrictEqual([HashSet.make("→", "★", "①", "龍")]);
  }).pipe(Effect.provide(nodeServices), Effect.runPromise));

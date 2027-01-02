import { fileURLToPath } from "node:url";

import { Array as Arr, Effect, FileSystem, Option, String as Str, pipe } from "effect";
import type { PlatformError } from "effect";
import type { Font } from "fontkitten";

import { fontOf, openedFont } from "#/style-theme/index.ts";

/**
 * @hime5 plover.og-card.shown
 * @internal
 */
export interface Shown {
  readonly title: string;
  readonly description: string;
}

/** @hime5 plover.og-card.text-block */
interface TextBlock {
  readonly size: number;
  readonly fill: string;
}

/** @hime5 plover.og-card.title-block */
const TITLE: TextBlock = { size: 64, fill: "#f5f6f7" };

/** @hime5 plover.og-card.description-block */
const DESCRIPTION: TextBlock = { size: 32, fill: "#b9c0c7" };

/** @hime5 plover.og-card.card-height */
const CARD_HEIGHT = 630;

/** @hime5 plover.og-card.left */
const LEFT = 96;

/** @hime5 plover.og-card.room */
const ROOM = 1008;

/** @hime5 plover.og-card.gap */
const GAP = 48;

/** @hime5 plover.og-card.halves */
const HALVES = 2;

/** @hime5 plover.og-card.line-height */
const LINE_HEIGHT = 1.25;

/** @hime5 plover.og-card.most-lines */
const MOST_LINES = 3;

/** @hime5 plover.og-card.nothing */
const NOTHING = 0;

/** @hime5 plover.og-card.after-head */
const AFTER_HEAD = 1;

/** @hime5 plover.og-card.ellipsis */
const ELLIPSIS = "…";

/** @hime5 plover.og-card.frame */
const FRAME =
  '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#14181c"/><rect width="24" height="630" fill="#f2b84b"/>';

/** @internal */
export const cardFont: Effect.Effect<Font, PlatformError.PlatformError, FileSystem.FileSystem> =
  Effect.gen(function* font() {
    const fs = yield* FileSystem.FileSystem;
    const file = import.meta
      .resolve("@expo-google-fonts/biz-udpgothic/700Bold/BIZUDPGothic_700Bold.ttf");
    const bytes = yield* fs.readFile(fileURLToPath(file));
    const read = yield* fontOf(bytes);
    return yield* Effect.fromOption(openedFont(read)).pipe(Effect.orDie);
  });

/** @hime5 plover.og-card.words */
const words = new Intl.Segmenter("und", { granularity: "word" });

/** @hime5 plover.og-card.graphemes */
const graphemes = new Intl.Segmenter("und", { granularity: "grapheme" });

const graphemesOf = (text: string): readonly string[] =>
  pipe(
    Arr.fromIterable(graphemes.segment(text)),
    Arr.map(({ segment }) => segment),
  );

/** @internal */
export const widthOf =
  (font: Font, size: number) =>
  (text: string): number => {
    const units = Arr.reduce(
      font.glyphsForString(text),
      NOTHING,
      (total, { advanceWidth }) => total + advanceWidth,
    );
    return (units * size) / font.unitsPerEm;
  };

const codeOf = Str.codePointAt(NOTHING);

const drawable = (font: Font, text: string): string => {
  const inOneLine = pipe(text, Str.replaceAll("\n", " "), Str.normalize());
  const known = pipe(
    Arr.fromIterable(inOneLine),
    Arr.filter((character) =>
      Option.exists(codeOf(character), (code) => font.hasGlyphForCodePoint(code)),
    ),
    Arr.join(""),
  );
  return pipe(Str.split(known, " "), Arr.filter(Str.isNonEmpty), Arr.join(" "));
};

/** @hime5 plover.og-card.opening-marks */
const OPENING_MARKS = [
  "「",
  "『",
  "（",
  "【",
  "〈",
  "《",
  "〔",
  "［",
  "｛",
  "“",
  "‘",
  "(",
  "[",
  "{",
] as const;

const opens = (text: string): boolean =>
  pipe(
    OPENING_MARKS,
    Arr.some((mark) => Str.endsWith(mark)(text)),
  );

const piecesOf = (text: string): readonly string[] =>
  Arr.reduce(
    Arr.fromIterable(words.segment(text)),
    Arr.of(""),
    (pieces: Arr.NonEmptyReadonlyArray<string>, { segment, isWordLike = false }) => {
      const starts = isWordLike || opens(segment);
      if (starts && !opens(Arr.lastNonEmpty(pieces))) {
        return Arr.append(pieces, segment);
      }
      return Arr.modifyLastNonEmpty(pieces, (piece) => `${piece}${segment}`);
    },
  );

const fitsIn =
  (font: Font, size: number) =>
  (line: string): boolean =>
    widthOf(font, size)(Str.trimEnd(line)) <= ROOM;

const ended =
  (fits: (line: string) => boolean) =>
  (line: string): string => {
    const cut = `${Str.trimEnd(line)}${ELLIPSIS}`;
    if (fits(cut)) {
      return cut;
    }
    return ended(fits)(pipe(graphemesOf(line), Arr.dropRight(AFTER_HEAD), Arr.join("")));
  };

/** @internal */
export const linesOf =
  (font: Font, size: number) =>
  (text: string): readonly string[] => {
    const fits = fitsIn(font, size);
    const pieces = pipe(
      piecesOf(drawable(font, text)),
      Arr.flatMap((piece) => {
        if (fits(piece)) {
          return [piece];
        }
        return graphemesOf(piece);
      }),
    );
    const lines = Arr.reduce(
      pieces,
      Arr.of(""),
      (filled: Arr.NonEmptyReadonlyArray<string>, piece) => {
        const longer = `${Arr.lastNonEmpty(filled)}${piece}`;
        if (fits(longer)) {
          return Arr.setLastNonEmpty(filled, longer);
        }
        return Arr.append(filled, piece);
      },
    );
    const [shown, hidden] = pipe(lines, Arr.map(Str.trimEnd), Arr.splitAt(MOST_LINES));
    if (Arr.isReadonlyArrayNonEmpty(hidden) && Arr.isReadonlyArrayNonEmpty(shown)) {
      return Arr.modifyLastNonEmpty(shown, ended(fits));
    }
    return shown;
  };

const lineDrawn =
  (font: Font, { size, fill }: TextBlock) =>
  (line: string, y: number): string => {
    const scale = size / font.unitsPerEm;
    const { outline } = Arr.reduce(
      font.glyphsForString(line),
      { x: LEFT, outline: "" },
      (drawn, { advanceWidth, path }) => {
        const placed = path.scale(scale, -scale).translate(drawn.x, y);
        return { x: drawn.x + advanceWidth * scale, outline: `${drawn.outline}${placed.toSVG()}` };
      },
    );
    return `<path fill="${fill}" d="${outline}"/>`;
  };

const heightOf = (lines: readonly string[], { size }: TextBlock): number =>
  lines.length * size * LINE_HEIGHT;

const blockDrawn =
  (font: Font, block: TextBlock) =>
  (lines: readonly string[], top: number): string =>
    pipe(
      lines,
      Arr.map((line, index) =>
        lineDrawn(font, block)(line, top + block.size + index * block.size * LINE_HEIGHT),
      ),
      Arr.join(""),
    );

/** @internal */
export const ogCardOf =
  (font: Font) =>
  ({ title, description }: Shown): string => {
    const titles = linesOf(font, TITLE.size)(title);
    const descriptions = linesOf(font, DESCRIPTION.size)(description);
    const above = heightOf(titles, TITLE) + GAP;
    const top = (CARD_HEIGHT - above - heightOf(descriptions, DESCRIPTION)) / HALVES;
    const drawn = [
      blockDrawn(font, TITLE)(titles, top),
      blockDrawn(font, DESCRIPTION)(descriptions, top + above),
    ];
    return `${FRAME}${Arr.join(drawn, "")}</svg>`;
  };

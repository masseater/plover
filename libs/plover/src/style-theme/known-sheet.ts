import type { KnownFace } from "@r_masseater/plover-theme/theme-fonts";
import { Array as Arr, Effect, HashSet, Order, String as Str, pipe } from "effect";
import { Hex } from "effect/encoding";

/** @hime5 plover.known-sheet.hash-length */
const HASH_LENGTH = 8;

/** @hime5 plover.known-sheet.assets */
const ASSETS = "assets";

/** @hime5 plover.known-sheet.hexadecimal */
const HEXADECIMAL = 16;

/** @hime5 plover.known-sheet.next */
const NEXT = 1;

const sheetNamed = (hash: string): string => `${ASSETS}/known-fonts-${hash}.css`;

/**
 * @hime5 plover.known-sheet.unnamed-sheet
 * @internal
 */
export const UNNAMED_SHEET = sheetNamed(Str.repeat(HASH_LENGTH)("0"));

/** @internal */
export const hashOf = (content: Uint8Array): Effect.Effect<string> =>
  Effect.promise(() => crypto.subtle.digest("SHA-256", Uint8Array.from(content))).pipe(
    Effect.map((digest) => pipe(Hex.encode(new Uint8Array(digest)), Str.takeLeft(HASH_LENGTH))),
  );

const hexadecimal = (character: number): string => character.toString(HEXADECIMAL);

const written = (from: number, to: number): string => {
  if (from === to) {
    return `U+${hexadecimal(from)}`;
  }
  return `U+${hexadecimal(from)}-${hexadecimal(to)}`;
};

/** @internal */
export const unicodeRange = (characters: HashSet.HashSet<number>): string => {
  const sorted = Arr.sort(characters, Order.Number);
  const starts = pipe(
    sorted,
    Arr.filter((character) => !HashSet.has(characters, character - NEXT)),
  );
  const ends = pipe(
    sorted,
    Arr.filter((character) => !HashSet.has(characters, character + NEXT)),
  );
  return pipe(Arr.zipWith(starts, ends, written), Arr.join(","));
};

/** @hime5 plover.known-sheet.known-file */
export interface KnownFile {
  readonly face: KnownFace;
  readonly file: string;
  readonly font: Uint8Array;
  readonly stretch: string;
  readonly characters: HashSet.HashSet<number>;
}

/** @internal */
export const fileNameOf = (face: KnownFace, font: Uint8Array): Effect.Effect<string> =>
  hashOf(font).pipe(
    Effect.map((hash) => `${face.name}-${Str.replace(" ", "-")(face.weight)}-known-${hash}.woff2`),
  );

const ruleOf = ({ face, file, stretch, characters }: KnownFile): string =>
  `@font-face{font-family:"${face.family}";font-style:normal;font-display:swap;font-stretch:${stretch};font-weight:${face.weight};src:url("./${file}") format("woff2");unicode-range:${unicodeRange(characters)}}`;

/** @internal */
export const sheetOf = (files: readonly KnownFile[]): string =>
  pipe(files, Arr.map(ruleOf), Arr.join("\n"));

/** @internal */
export const sheetNameOf = (sheet: string): Effect.Effect<string> =>
  hashOf(new TextEncoder().encode(sheet)).pipe(Effect.map(sheetNamed));

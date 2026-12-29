import { Array as Arr, String as Str, pipe } from "effect";

/**
 * @hime5 plover.plover-act.swapped.piece
 * @internal
 */
export interface Piece {
  readonly text: string;
  readonly found: boolean;
}

/** @internal */
export const piecesOf =
  (pattern: RegExp) =>
  (text: string): readonly Piece[] => {
    const pieces: Piece[] = [];
    let from = 0;
    for (const match of Str.matchAll(pattern)(text)) {
      const [found] = match;
      const { index = from } = match;
      pieces.push(
        { text: Str.slice(from, index)(text), found: false },
        { text: found, found: true },
      );
      from = index + found.length;
    }
    return [...pieces, { text: Str.slice(from)(text), found: false }];
  };

/** @internal */
export const swapped =
  (pattern: RegExp, make: (found: string) => string) =>
  (text: string): string =>
    pipe(
      piecesOf(pattern)(text),
      Arr.map((piece) => {
        if (piece.found) {
          return make(piece.text);
        }
        return piece.text;
      }),
      Arr.join(""),
    );

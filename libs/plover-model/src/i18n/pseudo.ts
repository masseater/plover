import { Array as Arr, Option, String as Str, pipe } from "effect";

/**
 * @hime5 plover.pseudo.pseudo-open
 * @internal
 */
export const PSEUDO_OPEN = "[!! ";

/**
 * @hime5 plover.pseudo.pseudo-close
 * @internal
 */
export const PSEUDO_CLOSE = " !!]";

/** @hime5 plover.pseudo.growth */
const GROWTH = 0.35;

/** @hime5 plover.pseudo.padding */
const PADDING = "~";

/** @hime5 plover.pseudo.plain */
const PLAIN = "aceinosuyzACEINOSUYZ";

/** @hime5 plover.pseudo.accents */
const ACCENTS = "àçéîñöšüýžÅÇÉÎÑÖŠÜÝŽ";

/** @hime5 plover.pseudo.accented-letters */
const ACCENTED: ReadonlyMap<string, string> = new Map(
  Arr.zip(Arr.fromIterable(PLAIN), Arr.fromIterable(ACCENTS)),
);

const accented = (letter: string): string =>
  pipe(
    Option.fromUndefinedOr(ACCENTED.get(letter)),
    Option.getOrElse(() => letter),
  );

/** @internal */
export const pseudoOf = (text: string): string => {
  const letters = Arr.fromIterable(text);
  const grown = Str.repeat(Math.ceil(letters.length * GROWTH))(PADDING);
  return `${PSEUDO_OPEN}${pipe(letters, Arr.map(accented), Arr.join(""))}${grown}${PSEUDO_CLOSE}`;
};

/** @internal */
export const markedOf = (text: string): string => `${PSEUDO_OPEN}${text}${PSEUDO_CLOSE}`;

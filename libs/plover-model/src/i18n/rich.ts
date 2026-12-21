import { Option, String as Str, pipe } from "effect";

/** @hime5 plover.rich.open */
const OPEN = "{#";

/** @hime5 plover.rich.close */
const CLOSE = "}";

/** @hime5 plover.rich.end */
const END = "{/";

/** @stability experimental */
export interface RichPart<Text extends string = string> {
  readonly text: Text;
  readonly tag: Option.Option<string>;
}

const plain = (text: string): readonly RichPart[] =>
  pipe(
    Option.liftPredicate(text, Str.isNonEmpty),
    Option.match({ onNone: () => [], onSome: (found) => [{ text: found, tag: Option.none() }] }),
  );

const taggedAt = (text: string, start: number): Option.Option<readonly [RichPart, string]> => {
  const opened = Str.slice(start + OPEN.length)(text);
  return pipe(
    Str.indexOf(CLOSE)(opened),
    Option.flatMap((nameEnd) => {
      const tag = Str.takeLeft(nameEnd)(opened);
      const inner = Str.slice(nameEnd + CLOSE.length)(opened);
      const ending = `${END}${tag}${CLOSE}`;
      return pipe(
        Str.indexOf(ending)(inner),
        Option.map((innerEnd) => [
          { text: Str.takeLeft(innerEnd)(inner), tag: Option.some(tag) },
          Str.slice(innerEnd + ending.length)(inner),
        ]),
      );
    }),
  );
};

/** @internal */
export const partsOf = (text: string): readonly RichPart[] =>
  Option.match(Str.indexOf(OPEN)(text), {
    onNone: () => plain(text),
    onSome: (start) =>
      Option.match(taggedAt(text, start), {
        onNone: () => plain(text),
        onSome: ([part, rest]) => [...plain(Str.takeLeft(start)(text)), part, ...partsOf(rest)],
      }),
  });

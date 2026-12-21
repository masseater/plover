import { chromeStackLineParser, geckoStackLineParser } from "@sentry/browser";
import { Array as Arr, Option, String as Str, pipe } from "effect";

/**
 * @hime5 plover.source-maps.frame
 * @internal
 */
export interface Frame {
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly name: string;
}

/** @hime5 plover.source-maps.opening-brace */
const OPENING_BRACE = " {";

/** @hime5 plover.source-maps.cause-heading */
const CAUSE_HEADING = "[cause]: ";

/** @hime5 plover.source-maps.start */
const START = 0;

/** @hime5 plover.source-maps.least-heading */
const LEAST_HEADING = 1;

/** @hime5 plover.source-maps.file-marker */
const FILE_MARKER = "@";

const [, chromeLine] = chromeStackLineParser;
const [, geckoLine] = geckoStackLineParser;

const placed = (
  parsed: ReturnType<typeof chromeLine>,
): Option.Option<{ file: string; line: number; column: number; name: string }> =>
  pipe(
    Option.fromNullishOr(parsed),
    Option.flatMap(({ filename, lineno, colno, function: name }) =>
      Option.all({
        file: Option.fromNullishOr(filename),
        line: Option.fromNullishOr(lineno),
        column: Option.fromNullishOr(colno),
        name: Option.some(name ?? "?"),
      }),
    ),
  );

const fileOf = (file: string): string =>
  pipe(
    Option.liftPredicate(file, Str.includes(FILE_MARKER)),
    Option.flatMap((marked) => Option.fromNullishOr(geckoLine(marked))),
    Option.flatMap(({ filename }) => Option.fromNullishOr(filename)),
    Option.getOrElse(() => file),
  );

const withoutBrace = (line: string): string => {
  if (Str.endsWith(OPENING_BRACE)(line)) {
    return Str.slice(START, -OPENING_BRACE.length)(line);
  }
  return line;
};

/** @internal */
export const frameOf = (line: string): Option.Option<Frame> => {
  const trimmed = withoutBrace(line);
  if (Str.startsWith(CAUSE_HEADING)(Str.trim(trimmed))) {
    return Option.none();
  }
  return pipe(
    placed(chromeLine(trimmed)),
    Option.map((frame) => ({ ...frame, file: fileOf(frame.file) })),
    Option.orElse(() => placed(geckoLine(trimmed))),
  );
};

const lineCount = (text: string): number => Arr.length(Str.split("\n")(text));

/** @internal */
export const framesOf = (exception: {
  readonly type: string;
  readonly message: string;
  readonly stacktrace: string;
}): readonly Frame[] => {
  const lines = Str.split("\n")(exception.stacktrace);
  const headed = pipe(
    Arr.head(lines),
    Option.exists(
      (first) => Str.startsWith(exception.type)(first) || Option.isNone(frameOf(first)),
    ),
  );
  const heading = Number(headed) * Math.max(LEAST_HEADING, lineCount(exception.message));
  return Arr.getSomes(Arr.map(Arr.drop(lines, heading), frameOf));
};

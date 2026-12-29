import { Array as Arr, Option, Predicate, Record as Rec, String as Str, pipe } from "effect";

/** @hime5 cloudflare-logs.redact.secret-keys */
const SECRET_KEYS: readonly string[] = ["context=", "token="];

const redactToken = (token: string): string =>
  pipe(
    SECRET_KEYS,
    Arr.findFirst((prefix) => Str.startsWith(prefix)(token)),
    Option.match({ onNone: () => token, onSome: (prefix) => `${prefix}***` }),
  );

const redactSegment = (segment: string): string =>
  pipe(Str.split(segment, "&"), Arr.map(redactToken), Arr.join("&"));

const isAddress = (text: string): boolean => Str.startsWith("/")(text) || Str.includes("://")(text);

const isQuery = (path: string, query: string): boolean =>
  Str.isNonEmpty(query) &&
  !Str.startsWith(".")(query) &&
  (isAddress(path) || Str.includes("=")(query));

const withoutQuery = (word: string): string => {
  const [path, ...rest] = Str.split(word, "?");
  if (isQuery(path, Arr.join(rest, "?"))) {
    return path;
  }
  return word;
};

const redactWord = (word: string): string => pipe(word, withoutQuery, redactSegment);

export const redactString = (text: string): string =>
  pipe(Str.split(text, " "), Arr.map(redactWord), Arr.join(" "));

export const redactLines = (text: string): string =>
  pipe(Str.split(text, "\n"), Arr.map(redactString), Arr.join("\n"));

export const redactValue = (value: unknown): unknown => {
  if (Predicate.isString(value)) {
    return redactLines(value);
  }
  if (Arr.isArray(value)) {
    return pipe(value, Arr.map(redactValue));
  }
  if (Predicate.isObject(value)) {
    return pipe(value, Rec.map(redactValue));
  }
  return value;
};

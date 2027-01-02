import { Array as Arr, Option, Predicate, String as Str, pipe } from "effect";

import { encodedJson } from "#/browser-telemetry/json-text.ts";

const attempted = (show: () => unknown): Option.Option<string> =>
  pipe(Option.liftThrowable(show)(), Option.filter(Predicate.isString));

const errorText = ({ name, message, stack }: Error): string => {
  const summary = pipe([name, message], Arr.filter(Str.isNonEmpty), Arr.join(": "));
  return pipe(
    Option.fromUndefinedOr(stack),
    Option.match({
      onNone: () => summary,
      onSome: (trace) => {
        if (pipe(trace, Str.includes(summary))) {
          return trace;
        }
        return `${summary}\n${trace}`;
      },
    }),
  );
};

/** @internal */
export const shownText = (value: unknown): string =>
  pipe(
    attempted(() => String(value)),
    Option.getOrElse(() => Object.prototype.toString.call(value)),
  );

/** @internal */
export const loggedText = (value: unknown): string => {
  if (value instanceof Error) {
    return errorText(value);
  }
  if (Predicate.isObjectOrArray(value)) {
    return pipe(
      encodedJson(value),
      Option.getOrElse(() => shownText(value)),
    );
  }
  return shownText(value);
};

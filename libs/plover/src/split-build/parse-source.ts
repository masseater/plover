import { Effect, String as Str } from "effect";
import { parse } from "vite/rolldown/utils";
import type { ParseResult, ParserOptions } from "vite/rolldown/utils";

const langOf = (file: string): NonNullable<ParserOptions["lang"]> => {
  if (Str.endsWith(".tsx")(file)) {
    return "tsx";
  }
  return "ts";
};

/** @internal */
export const parseSource = (file: string, code: string): Effect.Effect<ParseResult> =>
  Effect.promise(() => parse(file, code, { lang: langOf(file), sourceType: "module" }));

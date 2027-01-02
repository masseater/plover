import { Effect } from "effect";
import { parse } from "vite/rolldown/utils";
import type { ParseResult, ParserOptions } from "vite/rolldown/utils";

import { hasExtension } from "#/build-files/index.ts";

const langOf = (file: string): NonNullable<ParserOptions["lang"]> => {
  if (hasExtension("tsx")(file)) {
    return "tsx";
  }
  return "ts";
};

/** @internal */
export const parseSource = (file: string, code: string): Effect.Effect<ParseResult> =>
  Effect.promise(() => parse(file, code, { lang: langOf(file), sourceType: "module" }));

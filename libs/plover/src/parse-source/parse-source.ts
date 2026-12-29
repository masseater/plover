import { Effect, Option, Predicate } from "effect";
import { parse } from "vite/rolldown/utils";
import type { ESTree, ParseResult, ParserOptions } from "vite/rolldown/utils";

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

/** @internal */
export const keyName = (node: ESTree.Node): Option.Option<string> => {
  if (node.type === "Identifier") {
    return Option.some(node.name);
  }
  if (node.type === "Literal" && Predicate.isString(node.value)) {
    return Option.some(node.value);
  }
  return Option.none();
};

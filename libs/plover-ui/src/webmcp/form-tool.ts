import { Option, Predicate, pipe } from "effect";

import { toolNameOf, wordsOf } from "./tool-names.ts";
import type { Exposed } from "./tool-names.ts";

/** @hime5 plover.webmcp.no-tool */
const NO_TOOL: Readonly<Record<string, string>> = {};

/** @internal */
export const formToolAttributes = (
  service: unknown,
  options: Option.Option<Exposed>,
): Readonly<Record<string, string>> =>
  pipe(
    options,
    Option.filter(({ access, impact }) => access.name === "public" && impact !== "destructive"),
    Option.flatMap(() =>
      Option.liftPredicate(service, (found) => Predicate.hasProperty(found, "key")),
    ),
    Option.map(({ key }) => key),
    Option.filter(Predicate.isString),
    Option.match({
      onNone: () => NO_TOOL,
      onSome: (key) => ({ toolname: toolNameOf(key), tooldescription: wordsOf(key) }),
    }),
  );

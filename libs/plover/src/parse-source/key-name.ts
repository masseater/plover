import { Option, Predicate } from "effect";
import type { ESTree } from "vite/rolldown/utils";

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

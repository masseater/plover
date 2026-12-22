import { Array as Arr, Predicate, Record as Rec, String as Str, flow, pipe } from "effect";

/** @internal */
export interface Styled<Out> {
  readonly elementAttrs: Readonly<Record<string, string>>;
  readonly attr: (name: string, value: string) => Out;
}

/** @hime5 dorvelin.own-style.ending */
const ENDING = /;\s*$/u;

const propertyOf = flow(Str.camelToSnake, Str.snakeToKebab);

const written = (style: Readonly<Record<string, string | undefined>>): readonly string[] =>
  pipe(
    Rec.toEntries(style),
    Arr.filter(([, value]) => Predicate.isNotUndefined(value)),
    Arr.map(([name, value]) => `${propertyOf(name)}:${value}`),
  );

/** @internal */
export const ownStyle =
  (style: Readonly<Record<string, string | undefined>>) =>
  <Out>(node: Styled<Out>): Out => {
    const { style: given = "" } = node.elementAttrs;
    const rules = pipe(
      [pipe(given, Str.replace(ENDING, "")), ...written(style)],
      Arr.filter(Str.isNonEmpty),
    );
    return node.attr("style", Arr.join(rules, ";"));
  };

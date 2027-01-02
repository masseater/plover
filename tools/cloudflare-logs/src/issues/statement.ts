import {
  Array as Arr,
  Effect,
  Number as Num,
  Option,
  Predicate,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import { parse } from "vite-plus";

/** @hime5 cloudflare-logs.issues.statement.functions */
const FUNCTIONS: readonly string[] = [
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
];

/** @hime5 cloudflare-logs.issues.statement.after-head */
const AFTER_HEAD = 1;

/** @hime5 cloudflare-logs.issues.statement.place-step */
const PLACE_STEP = 1;

/** @hime5 cloudflare-logs.issues.statement.start */
const START = 0;

/** @hime5 cloudflare-logs.issues.statement.ast-node */
export interface AstNode {
  readonly type: string;
  readonly start: number;
  readonly end: number;
  readonly [key: string]: unknown;
}

const isNode: Predicate.Refinement<unknown, AstNode> = (value): value is AstNode =>
  Predicate.isObject(value) &&
  Predicate.hasProperty(value, "type") &&
  Predicate.hasProperty(value, "start") &&
  Predicate.hasProperty(value, "end") &&
  Predicate.isString(value.type) &&
  Predicate.isNumber(value.start) &&
  Predicate.isNumber(value.end);

const listOf = (value: unknown): readonly unknown[] => {
  if (Arr.isArray(value)) {
    return value;
  }
  return [value];
};

const childrenOf = (node: AstNode): readonly AstNode[] =>
  pipe(Rec.values({ ...node }), Arr.flatMap(listOf), Arr.filter(isNode));

const holds =
  (offset: number) =>
  (node: AstNode): boolean =>
    node.start <= offset && offset < node.end;

const pathTo = (node: AstNode, offset: number): readonly AstNode[] => [
  node,
  ...pipe(
    childrenOf(node),
    Arr.findFirst(holds(offset)),
    Option.match({
      onNone: (): readonly AstNode[] => [],
      onSome: (child) => pathTo(child, offset),
    }),
  ),
];

const isFunction = (node: AstNode): boolean => Arr.contains(FUNCTIONS, node.type);

const isBlock = (node: AstNode): boolean => Arr.isArray(node["body"]);

const statementIn = (inside: readonly AstNode[]): Option.Option<AstNode> =>
  pipe(
    Arr.head(inside),
    Option.filter(isBlock),
    Option.flatMap(() => Arr.get(inside, AFTER_HEAD)),
  );

/** @internal */
export const programOf = (file: string, source: string): Effect.Effect<Option.Option<AstNode>> =>
  Effect.map(
    Effect.promise(() => parse(file, source)),
    (parsed) =>
      pipe(
        Option.liftPredicate(parsed.program, () => Arr.isReadonlyArrayEmpty(parsed.errors)),
        Option.filter(isNode),
      ),
  );

const offsetOf = (source: string, line: number, column: number): number =>
  pipe(
    Str.split(source, "\n"),
    Arr.take(line - PLACE_STEP),
    Arr.map((text: string) => Str.length(text) + PLACE_STEP),
    Num.sumAll,
  ) +
  column -
  PLACE_STEP;

const lineOf = (source: string, offset: number): number =>
  Arr.length(Str.split(Str.slice(START, offset)(source), "\n"));

const bodyStart = (fn: AstNode): Option.Option<number> =>
  pipe(
    Option.liftPredicate(
      fn,
      (node) => node.type === "ArrowFunctionExpression" && node["expression"] === true,
    ),
    Option.flatMap((node) => Option.liftPredicate(node["body"], isNode)),
    Option.map((body) => body.start),
  );

const startIn = (path: readonly AstNode[]): Option.Option<number> => {
  const fnIndex = pipe(path, Arr.findLastIndex(isFunction));
  return Option.match(fnIndex, {
    onNone: () =>
      pipe(
        Arr.get(path, AFTER_HEAD),
        Option.map((node) => node.start),
      ),
    onSome: (index) => {
      const inside = Arr.drop(path, index + PLACE_STEP);
      return pipe(
        statementIn(inside),
        Option.map((node) => node.start),
        Option.orElse(() => Option.flatMap(Arr.get(path, index), bodyStart)),
        Option.orElse(() => Option.map(Arr.get(path, index), (node) => node.start)),
      );
    },
  });
};

/** @internal */
export const statementLine = (
  program: AstNode,
  source: string,
  place: { readonly line: number; readonly column: number },
): Option.Option<number> =>
  pipe(
    pathTo(program, offsetOf(source, place.line, place.column)),
    startIn,
    Option.map((start) => lineOf(source, start)),
  );

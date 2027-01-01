import { Array as Arr, Option, Order, Predicate, Schema, SchemaAST, pipe } from "effect";

import { annotationsOf, nodesIn } from "#/data-class/index.ts";

/**
 * @hime5 plover.bounded-text.text-bounds
 * @stability experimental
 */
export interface TextBounds {
  readonly max: number;
  readonly allowBlank?: boolean | undefined;
}

/** @hime5 plover.bounded-text.filled-line */
const FILLED_LINE = /^[^\S\r\n]*[^\s][^\r\n]*$/u;

/** @hime5 plover.bounded-text.any-line */
const ANY_LINE = /^[^\r\n]*$/u;

/** @hime5 plover.bounded-text.filled-lines */
const FILLED_LINES = /^\s*\S/u;

/** @stability experimental */
export const lineSchema = ({ max, allowBlank = false }: TextBounds): typeof Schema.String => {
  const line = Schema.String.check(Schema.isMaxLength(max));
  if (allowBlank) {
    return line.check(Schema.isPattern(ANY_LINE));
  }
  return line.check(Schema.isPattern(FILLED_LINE));
};

/** @hime5 plover.bounded-text.lines-key */
const LINES_KEY = "plover/lines";

/** @stability experimental */
export const linesSchema = ({ max, allowBlank = false }: TextBounds): typeof Schema.String => {
  const lines = Schema.String.annotate({ [LINES_KEY]: true }).check(Schema.isMaxLength(max));
  if (allowBlank) {
    return lines;
  }
  return lines.check(Schema.isPattern(FILLED_LINES));
};

const filtersIn = (check: SchemaAST.Check<never>): readonly SchemaAST.Check<never>[] => {
  if (Predicate.isTagged(check, "FilterGroup")) {
    return pipe(check.checks, Arr.flatMap(filtersIn));
  }
  return [check];
};

/** @hime5 plover.bounded-text.bounded */
const Bounded = Schema.Struct({
  arbitraryConstraint: Schema.Struct({ maxLength: Schema.Finite }),
});

const maxLengthIn = (check: SchemaAST.Check<never>): Option.Option<number> =>
  pipe(
    Schema.decodeUnknownOption(Bounded)(check.annotations),
    Option.map(({ arbitraryConstraint }) => arbitraryConstraint.maxLength),
  );

/** @internal */
export const maxLengthOf = (ast: SchemaAST.AST): Option.Option<number> =>
  pipe(
    ast.checks ?? [],
    Arr.flatMap(filtersIn),
    Arr.map(maxLengthIn),
    Arr.getSomes,
    Arr.match({
      onEmpty: () => Option.none(),
      onNonEmpty: (all) => Option.some(Arr.min(all, Order.Number)),
    }),
  );

/** @internal */
export const isLines = (ast: SchemaAST.AST): boolean =>
  pipe(
    annotationsOf(ast),
    Arr.some((annotations = {}) => annotations[LINES_KEY] === true),
  );

const isUnbounded = (ast: SchemaAST.AST): boolean =>
  (SchemaAST.isString(ast) || SchemaAST.isTemplateLiteral(ast)) && Option.isNone(maxLengthOf(ast));

/** @internal */
export const unboundedIn = (schema: Schema.Top): Option.Option<string> => {
  const ast = SchemaAST.toType(schema.ast);
  if (!SchemaAST.isObjects(ast)) {
    return Option.none();
  }
  return pipe(
    ast.propertySignatures,
    Arr.findFirst(({ type }) => pipe(nodesIn(type), Arr.some(isUnbounded))),
    Option.map(({ name }) => String(name)),
  );
};

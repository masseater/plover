import { Array as Arr, Option, Predicate, Schema, SchemaAST, pipe } from "effect";

import { nodesIn } from "#/data-class/index.ts";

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

/** @stability experimental */
export const linesSchema = ({ max, allowBlank = false }: TextBounds): typeof Schema.String => {
  const lines = Schema.String.check(Schema.isMaxLength(max));
  if (allowBlank) {
    return lines;
  }
  return lines.check(Schema.isPattern(FILLED_LINES));
};

const filtersIn = (check: SchemaAST.Check<never>): readonly SchemaAST.Check<never>[] => {
  if (check._tag === "FilterGroup") {
    return pipe(check.checks, Arr.flatMap(filtersIn));
  }
  return [check];
};

const hasMaxLength = (check: SchemaAST.Check<never>): boolean =>
  Predicate.hasProperty(check.annotations, "arbitraryConstraint") &&
  Predicate.hasProperty(check.annotations.arbitraryConstraint, "maxLength");

const isUnbounded = (ast: SchemaAST.AST): boolean =>
  (SchemaAST.isString(ast) || SchemaAST.isTemplateLiteral(ast)) &&
  !pipe(ast.checks ?? [], Arr.flatMap(filtersIn), Arr.some(hasMaxLength));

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

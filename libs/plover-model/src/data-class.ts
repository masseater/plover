import { Array as Arr, Option, Predicate, Record as Rec, Schema, SchemaAST, pipe } from "effect";

/** @hime5 plover.data-class.data-classes */
const DATA_CLASSES = {
  public: "public",
  internal: "internal",
  pii: "pii",
  secret: "secret",
} as const;

/** @stability experimental */
export type DataClass = (typeof DATA_CLASSES)[keyof typeof DATA_CLASSES];

/** @hime5 plover.data-class.key */
const KEY = "plover/dataClass";

/** @hime5 plover.data-class.hidden */
const HIDDEN: ReadonlySet<DataClass> = new Set([DATA_CLASSES.pii, DATA_CLASSES.secret]);

/**
 * @hime5 plover.data-class.redacted
 * @internal
 */
export const REDACTED = "[REDACTED]";

/** @stability experimental */
export const classified =
  (dataClass: DataClass) =>
  <Classified extends Schema.Top>(schema: Classified): Classified["Rebuild"] =>
    schema.annotate({ [KEY]: dataClass });

/**
 * @hime5 plover.data-class.pii-string
 * @stability experimental
 */
export const PiiString = Schema.String.pipe(classified(DATA_CLASSES.pii));

/** @stability experimental */
export const piiStringSchema = (): typeof PiiString => PiiString;

/**
 * @hime5 plover.data-class.secret-string
 * @stability experimental
 */
export const SecretString = Schema.String.pipe(classified(DATA_CLASSES.secret));

/** @stability experimental */
export const secretStringSchema = (): typeof SecretString => SecretString;

const classOf = (ast: SchemaAST.AST): Option.Option<DataClass> =>
  Option.fromUndefinedOr(SchemaAST.resolveAt<DataClass>(KEY)(ast));

const isHidden = (ast: SchemaAST.AST): boolean =>
  Option.exists(classOf(ast), (found) => HIDDEN.has(found));

const fieldsOf = (ast: SchemaAST.AST): readonly SchemaAST.AST[] => {
  if (SchemaAST.isObjects(ast)) {
    return pipe(
      ast.propertySignatures,
      Arr.map(({ type }) => type),
    );
  }
  if (SchemaAST.isArrays(ast)) {
    return [...ast.elements, ...ast.rest];
  }
  return [];
};

const membersOf = (ast: SchemaAST.AST): readonly SchemaAST.AST[] => {
  if (SchemaAST.isUnion(ast)) {
    return ast.types;
  }
  if (SchemaAST.isDeclaration(ast)) {
    return ast.typeParameters;
  }
  if (SchemaAST.isSuspend(ast)) {
    return [ast.thunk()];
  }
  return [];
};

const childrenOf = (ast: SchemaAST.AST): readonly SchemaAST.AST[] => [
  ...fieldsOf(ast),
  ...membersOf(ast),
];

const classesIn =
  (seen: ReadonlySet<SchemaAST.AST>) =>
  (ast: SchemaAST.AST): readonly DataClass[] => {
    if (seen.has(ast)) {
      return [];
    }
    const next = new Set([...seen, ast]);
    return [
      ...Option.toArray(classOf(ast)),
      ...pipe(childrenOf(ast), Arr.flatMap(classesIn(next))),
    ];
  };

/** @hime5 plover.data-class.none-seen */
const NONE_SEEN: ReadonlySet<SchemaAST.AST> = new Set();

/** @internal */
export const dataClassesOf = (schema: Schema.Top): readonly DataClass[] =>
  pipe(
    [schema.ast, SchemaAST.toEncoded(schema.ast)],
    Arr.flatMap(classesIn(NONE_SEEN)),
    Arr.dedupe,
  );

/** @internal */
export const holdsSecret = (schema: Schema.Top): boolean =>
  pipe(
    [schema.ast, SchemaAST.toEncoded(schema.ast)],
    Arr.flatMap(classesIn(NONE_SEEN)),
    Arr.contains<DataClass>(DATA_CLASSES.secret),
  );

const fitting =
  (value: unknown) =>
  (ast: SchemaAST.AST): boolean =>
    Schema.is(Schema.make(ast))(value);

/** @hime5 plover.data-class.redact */
type Redact = (ast: SchemaAST.AST, value: unknown) => unknown;

const redactedArray =
  (redact: Redact) =>
  (ast: SchemaAST.Arrays, items: readonly unknown[]): readonly unknown[] =>
    pipe(
      items,
      Arr.map((item, at) =>
        pipe(
          Arr.get(ast.elements, at),
          Option.orElse(() => Arr.head(ast.rest)),
          Option.match({ onNone: () => item, onSome: (element) => redact(element, item) }),
        ),
      ),
    );

const fieldIn =
  (ast: SchemaAST.Objects) =>
  (name: string): Option.Option<SchemaAST.AST> =>
    pipe(
      ast.propertySignatures,
      Arr.findFirst((signature) => signature.name === name),
      Option.map(({ type }) => type),
    );

const redactedObject =
  (redact: Redact) =>
  (
    ast: SchemaAST.Objects,
    value: Readonly<Record<string, unknown>>,
  ): Readonly<Record<string, unknown>> =>
    pipe(
      value,
      Rec.map((field, name) =>
        Option.match(fieldIn(ast)(name), {
          onNone: () => field,
          onSome: (type) => redact(type, field),
        }),
      ),
    );

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  Predicate.isObject(value) && !Arr.isArray(value);

const isList = (value: unknown): value is readonly unknown[] => Arr.isArray(value);

const redactedInside =
  (redact: Redact) =>
  (ast: SchemaAST.AST, value: unknown): unknown => {
    if (SchemaAST.isObjects(ast) && isRecord(value)) {
      return redactedObject(redact)(ast, value);
    }
    if (SchemaAST.isArrays(ast) && isList(value)) {
      return redactedArray(redact)(ast, value);
    }
    return pipe(
      membersOf(ast),
      Arr.findFirst(fitting(value)),
      Option.match({ onNone: () => value, onSome: (member) => redact(member, value) }),
    );
  };

const redactedAt: Redact = (ast, value) => {
  if (isHidden(ast)) {
    return REDACTED;
  }
  return redactedInside(redactedAt)(ast, value);
};

/** @stability experimental */
export const redactBySchema =
  <Shown extends Schema.Top>(schema: Shown) =>
  (value: Shown["Type"]): unknown =>
    redactedAt(SchemaAST.toType(schema.ast), value);

/** @internal */
export const redactEncoded =
  (schema: Schema.Top) =>
  (encoded: unknown): unknown =>
    redactedAt(SchemaAST.toEncoded(schema.ast), encoded);

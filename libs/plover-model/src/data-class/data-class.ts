import { Array as Arr, Option, Predicate, Record as Rec, Schema, SchemaAST, pipe } from "effect";

/** @hime5 plover.data-class.hidden */
const HIDDEN = { public: false, internal: false, pii: true, secret: true };

/** @stability experimental */
export type DataClass = keyof typeof HIDDEN;

/** @hime5 plover.data-class.key */
const KEY = "plover/dataClass";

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
export const PiiString = Schema.String.pipe(classified("pii"));

/** @stability experimental */
export const piiStringSchema = (): typeof PiiString => PiiString;

/**
 * @hime5 plover.data-class.secret-string
 * @stability experimental
 */
export const SecretString = Schema.String.pipe(classified("secret"));

/** @stability experimental */
export const secretStringSchema = (): typeof SecretString => SecretString;

const annotationsOf = (
  ast: SchemaAST.AST,
): readonly (Schema.Annotations.Annotations | undefined)[] => [
  ...pipe(
    ast.checks ?? [],
    Arr.map((check) => check.annotations),
    Arr.reverse,
  ),
  ast.annotations,
];

/** @hime5 plover.data-class.classes */
const CLASSES: ReadonlySet<unknown> = new Set(Rec.keys(HIDDEN));

const isDataClass = (value: unknown): value is DataClass => CLASSES.has(value);

const classOf = (ast: SchemaAST.AST): Option.Option<DataClass> =>
  pipe(
    annotationsOf(ast),
    Arr.map((annotations = {}) => annotations[KEY]),
    Arr.findFirst(isDataClass),
  );

const isHidden = (ast: SchemaAST.AST): boolean =>
  Option.exists(classOf(ast), (found) => HIDDEN[found]);

const fieldsOf = (ast: SchemaAST.AST): readonly SchemaAST.AST[] => {
  if (SchemaAST.isObjects(ast)) {
    return pipe(
      [...ast.propertySignatures, ...ast.indexSignatures],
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

const encodedFormsOf = (ast: SchemaAST.AST): readonly SchemaAST.AST[] =>
  pipe(
    ast.encoding ?? [],
    Arr.map(({ to }) => to),
  );

const childrenOf = (ast: SchemaAST.AST): readonly SchemaAST.AST[] => [
  ...fieldsOf(ast),
  ...membersOf(ast),
  ...encodedFormsOf(ast),
];

/** @hime5 plover.data-class.found */
type Found = Readonly<{ ast: SchemaAST.AST; dataClass: DataClass }>;

const foundIn =
  (seen: ReadonlySet<SchemaAST.AST>) =>
  (ast: SchemaAST.AST): readonly Found[] => {
    if (seen.has(ast)) {
      return [];
    }
    const next = new Set([...seen, ast]);
    return [
      ...pipe(
        classOf(ast),
        Option.map((dataClass) => ({ ast, dataClass })),
        Option.toArray,
      ),
      ...pipe(childrenOf(ast), Arr.flatMap(foundIn(next))),
    ];
  };

/** @hime5 plover.data-class.none-seen */
const NONE_SEEN: ReadonlySet<SchemaAST.AST> = new Set();

const classesIn = (ast: SchemaAST.AST): readonly DataClass[] =>
  pipe(
    foundIn(NONE_SEEN)(ast),
    Arr.map(({ dataClass }) => dataClass),
    Arr.dedupe,
  );

/** @internal */
export const dataClassesOf = (schema: Schema.Top): readonly DataClass[] => classesIn(schema.ast);

/** @internal */
export const holdsSecret = (schema: Schema.Top): boolean =>
  pipe(dataClassesOf(schema), Arr.contains<DataClass>("secret"));

const accepts =
  (value: unknown) =>
  (ast: SchemaAST.AST): boolean =>
    Schema.is(Schema.make(SchemaAST.toEncoded(ast)))(value);

const decodes =
  (value: unknown) =>
  (ast: SchemaAST.AST): boolean =>
    pipe(
      value,
      Schema.decodeUnknownOption(Schema.make<Schema.Decoder<unknown>>(ast)),
      Option.isSome,
    );

/** @internal */
export const unredactable = (schema: Schema.Top): boolean =>
  pipe(
    foundIn(NONE_SEEN)(Schema.toCodecJson(schema).ast),
    Arr.some(({ ast, dataClass }) => HIDDEN[dataClass] && !decodes(REDACTED)(ast)),
  );

const holdsHidden = (ast: SchemaAST.AST): boolean =>
  pipe(
    classesIn(ast),
    Arr.some((found) => HIDDEN[found]),
  );

/** @hime5 plover.data-class.redact */
type Redact = (ast: SchemaAST.AST, value: unknown) => unknown;

/** @hime5 plover.data-class.repeated */
const REPEATED = 1;

const itemsOf = (
  { elements, rest }: SchemaAST.Arrays,
  length: number,
): ((at: number) => Option.Option<SchemaAST.AST>) => {
  const last = pipe(rest, Arr.drop(REPEATED));
  const lastFrom = length - last.length;
  return (at) => {
    if (at < elements.length) {
      return Arr.get(elements, at);
    }
    if (at >= lastFrom) {
      return Arr.get(last, at - lastFrom);
    }
    return Arr.head(rest);
  };
};

const redactedArray =
  (redact: Redact) =>
  (ast: SchemaAST.Arrays, items: readonly unknown[]): readonly unknown[] =>
    pipe(
      items,
      Arr.map((item, at) =>
        pipe(
          itemsOf(ast, items.length)(at),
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
      Option.orElse(() =>
        pipe(
          ast.indexSignatures,
          Arr.findFirst(({ parameter }) => accepts(name)(parameter)),
        ),
      ),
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

const redactedMember =
  (redact: Redact) =>
  (ast: SchemaAST.AST, value: unknown): unknown => {
    const fitting = pipe(membersOf(ast), Arr.filter(accepts(value)));
    return pipe(
      fitting,
      Arr.findFirst(holdsHidden),
      Option.orElse(() => Arr.head(fitting)),
      Option.match({
        onNone: () => {
          if (holdsHidden(ast)) {
            return REDACTED;
          }
          return value;
        },
        onSome: (member) => redact(member, value),
      }),
    );
  };

const redactedInside =
  (redact: Redact) =>
  (ast: SchemaAST.AST, value: unknown): unknown => {
    if (SchemaAST.isObjects(ast) && isRecord(value)) {
      return redactedObject(redact)(ast, value);
    }
    if (SchemaAST.isArrays(ast) && isList(value)) {
      return redactedArray(redact)(ast, value);
    }
    return redactedMember(redact)(ast, value);
  };

const redactedAt: Redact = (ast, value) => {
  if (isHidden(ast)) {
    return REDACTED;
  }
  return pipe(
    encodedFormsOf(ast),
    Arr.last,
    Option.match({
      onNone: () => redactedInside(redactedAt)(ast, value),
      onSome: (encoded) => redactedAt(encoded, value),
    }),
  );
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
    redactedAt(Schema.toCodecJson(schema).ast, encoded);

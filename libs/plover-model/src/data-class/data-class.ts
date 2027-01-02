import {
  Array as Arr,
  Effect,
  Option,
  Predicate,
  Record as Rec,
  Schema,
  SchemaAST,
  pipe,
} from "effect";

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

/** @internal */
export const annotationsOf = (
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

const isDataClass: Predicate.Refinement<unknown, DataClass> = (value): value is DataClass =>
  CLASSES.has(value);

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

const nodesAfter =
  (seen: ReadonlySet<SchemaAST.AST>) =>
  (ast: SchemaAST.AST): readonly SchemaAST.AST[] => {
    if (seen.has(ast)) {
      return [];
    }
    const next = new Set([...seen, ast]);
    return [ast, ...pipe(childrenOf(ast), Arr.flatMap(nodesAfter(next)))];
  };

/** @hime5 plover.data-class.none-seen */
const NONE_SEEN: ReadonlySet<SchemaAST.AST> = new Set();

/** @internal */
export const nodesIn: (ast: SchemaAST.AST) => readonly SchemaAST.AST[] = nodesAfter(NONE_SEEN);

const classesIn = (ast: SchemaAST.AST): readonly DataClass[] =>
  pipe(
    nodesIn(ast),
    Arr.flatMap((node) => Option.toArray(classOf(node))),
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

const hiddenCount = (ast: SchemaAST.AST): number =>
  pipe(SchemaAST.toType(ast), nodesIn, Arr.countBy(isHidden));

const losesHidden = (ast: SchemaAST.AST, encoded: SchemaAST.AST): boolean =>
  hiddenCount(encoded) < hiddenCount(ast);

const isHiddenWhole = (ast: SchemaAST.AST): boolean =>
  isHidden(ast) ||
  pipe(
    encodedFormsOf(ast),
    Arr.last,
    Option.exists((encoded) => losesHidden(ast, encoded)),
  );

/** @internal */
export const unredactable = (schema: Schema.Top): boolean =>
  pipe(
    nodesIn(Schema.toCodecJson(schema).ast),
    Arr.some((node) => isHiddenWhole(node) && !decodes(REDACTED)(node)),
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

const isRecord: Predicate.Refinement<unknown, Readonly<Record<string, unknown>>> = (
  value,
): value is Readonly<Record<string, unknown>> => Predicate.isObject(value) && !Arr.isArray(value);

const isList: Predicate.Refinement<unknown, readonly unknown[]> = (
  value,
): value is readonly unknown[] => Arr.isArray(value);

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
  if (isHiddenWhole(ast)) {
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

/** @internal */
export const encodeRedacted =
  <Value>(schema: Schema.Codec<Value, unknown>) =>
  (value: Value): Effect.Effect<unknown, Schema.SchemaError> =>
    Schema.encodeEffect(Schema.toCodecJson(schema))(value).pipe(Effect.map(redactEncoded(schema)));

/** @internal */
export const redactFailure =
  <Failure>(schema: Schema.Codec<Failure, unknown>) =>
  (failure: Failure): Effect.Effect<Failure> => {
    const decode = Schema.decodeUnknownEffect(Schema.toCodecJson(schema));
    return encodeRedacted(schema)(failure).pipe(Effect.flatMap(decode), Effect.orDie);
  };

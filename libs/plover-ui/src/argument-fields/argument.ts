import { isLines, maxLengthOf } from "@r_masseater/plover-model/bounded-text";
import { defineMessages } from "@r_masseater/plover-model/i18n";
import {
  Array as Arr,
  Number as Num,
  Option,
  Predicate,
  Schema,
  SchemaAST,
  String as Str,
  flow,
  pipe,
} from "effect";
import type { Validation } from "effect/ui";

/**
 * @hime5 plover.command-form.argument-messages
 * @internal
 */
export const argumentMessages = defineMessages({
  locales: ["en", "ja"],
  defaultLocale: "en",
  messages: {
    required: { en: "Fill this in", ja: "入力してください" },
    tooLong: {
      en: "Use at most {$max} characters. You have entered {$length}.",
      ja: "{$max} 文字以内で入力してください。今は {$length} 文字です。",
    },
    refused: { en: "This cannot be used here", ja: "この値は使えません" },
  },
});

/** @hime5 plover.command-form.kind */
export type Kind = "line" | "lines" | "number" | "choice" | "switch";

/**
 * @hime5 plover.command-form.argument
 * @internal
 */
export interface Argument {
  readonly kind: Kind;
  readonly required: boolean;
  readonly choices: readonly string[];
  readonly options: Validation.FieldOptions<typeof Schema.String, unknown>;
  readonly valueOf: (text: string) => Option.Option<unknown>;
}

/**
 * @hime5 plover.command-form.on
 * @internal
 */
export const ON = "on";

const isMissing = (ast: SchemaAST.AST): boolean =>
  SchemaAST.isNull(ast) || SchemaAST.isUndefined(ast);

const membersOf = (ast: SchemaAST.AST): readonly SchemaAST.AST[] => {
  if (SchemaAST.isUnion(ast)) {
    return pipe(ast.types, Arr.filter(Predicate.not(isMissing)));
  }
  return [ast];
};

const choicesOf = (ast: SchemaAST.AST): readonly SchemaAST.LiteralValue[] => {
  if (SchemaAST.isLiteral(ast)) {
    return [ast.literal];
  }
  if (SchemaAST.isEnum(ast)) {
    return pipe(
      ast.enums,
      Arr.map(([, value]) => value),
    );
  }
  return [];
};

const literalsOf = (members: readonly SchemaAST.AST[]): readonly SchemaAST.LiteralValue[] =>
  pipe(members, Arr.flatMap(choicesOf));

const textKindOf = (ast: SchemaAST.AST): Kind => {
  if (isLines(ast)) {
    return "lines";
  }
  return "line";
};

/** @hime5 plover.command-form.only-entry */
const ONLY_ENTRY = 1;

const kindOf = (members: readonly SchemaAST.AST[]): Option.Option<Kind> => {
  if (pipe(members, Arr.every(flow(choicesOf, Arr.isReadonlyArrayNonEmpty)))) {
    return Option.some("choice");
  }
  return pipe(
    Arr.head(members),
    Option.filter(() => members.length === ONLY_ENTRY),
    Option.flatMap((ast): Option.Option<Kind> => {
      if (SchemaAST.isString(ast)) {
        return Option.some(textKindOf(ast));
      }
      if (SchemaAST.isNumber(ast)) {
        return Option.some("number");
      }
      return Option.liftPredicate("switch" as const, () => SchemaAST.isBoolean(ast));
    }),
  );
};

const typed =
  (kind: Kind, literals: readonly SchemaAST.LiteralValue[]) =>
  (text: string): Option.Option<SchemaAST.LiteralValue> => {
    if (kind === "switch") {
      return Option.some(text === ON);
    }
    if (kind === "number") {
      return Num.parse(Str.trim(text));
    }
    if (kind === "choice") {
      return pipe(
        literals,
        Arr.findFirst((literal) => String(literal) === text),
      );
    }
    return Option.some(text);
  };

const maxLengthIn = (members: readonly SchemaAST.AST[]): Option.Option<number> =>
  pipe(Arr.head(members), Option.flatMap(maxLengthOf));

const lengthRule = (max: number): Validation.Rule<string> => [
  (text): boolean => text.length <= max,
  (text): string => argumentMessages.text("tooLong", { max, length: text.length }),
];

/** @hime5 plover.command-form.no-value */
const NO_VALUE = Option.getOrNull(Option.none());

const requirement = (required: boolean): Readonly<{ required?: string }> => {
  if (required) {
    return { required: argumentMessages.text("required") };
  }
  return {};
};

/** @internal */
export const argumentOf = (schema: Schema.Top): Option.Option<Argument> => {
  const ast = SchemaAST.toType(schema.ast);
  const members = membersOf(ast);
  const literals = literalsOf(members);
  const accepts = Schema.is(Schema.make(ast));
  const argumentAs = (kind: Kind): Argument => {
    const read = typed(kind, literals);
    const isLeftOut = (text: string): boolean =>
      kind !== "switch" && Str.isEmpty(Str.trim(text)) && !accepts(text);
    const required = isLeftOut("") && !SchemaAST.isOptional(ast) && !accepts(NO_VALUE);
    const fits = (text: string): boolean => pipe(read(text), Option.exists(accepts));
    return {
      kind,
      required,
      choices: pipe(literals, Arr.map(String)),
      options: {
        value: Schema.String,
        isEmpty: isLeftOut,
        rules: [
          ...pipe(maxLengthIn(members), Option.map(lengthRule), Option.toArray),
          [fits, argumentMessages.text("refused")],
        ],
        ...requirement(required),
      },
      valueOf: (text): Option.Option<unknown> => {
        if (isLeftOut(text)) {
          return Option.liftPredicate(NO_VALUE, accepts);
        }
        return read(text);
      },
    };
  };
  return pipe(kindOf(members), Option.map(argumentAs));
};

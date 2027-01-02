import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import { Option, Predicate, Record as Rec, Schema, pipe } from "effect";
import { Validation } from "effect/ui";

import type { AutofillToken } from "#/forms/index.ts";

import { ON, argumentOf } from "./argument.ts";
import type { Argument } from "./argument.ts";

/**
 * @hime5 plover.command-form.drawn
 * @internal
 */
export interface Drawn {
  readonly argument: Argument;
  readonly label: LocalizedText;
  readonly description: Option.Option<LocalizedText>;
  readonly placeholder: Option.Option<LocalizedText>;
  readonly autocomplete: AutofillToken;
  readonly initial: string;
  readonly choices: Readonly<Record<string, LocalizedText>>;
}

/**
 * @hime5 plover.command-form.form-spec
 * @internal
 */
export interface FormSpec {
  readonly key: string;
  readonly fields: Readonly<Record<string, Drawn>>;
  readonly submit: LocalizedText;
  readonly marks: Readonly<Record<string, string>>;
}

const isFormSpec: Predicate.Refinement<unknown, FormSpec> = (value): value is FormSpec =>
  Predicate.hasProperty(value, "fields") && Predicate.hasProperty(value, "submit");

/**
 * @hime5 plover.command-form.form-spec-schema
 * @internal
 */
export const FormSpecSchema = Schema.declare(isFormSpec);

/**
 * @hime5 plover.command-form.written
 * @internal
 */
export interface Written {
  readonly label: LocalizedText;
  readonly description?: LocalizedText;
  readonly placeholder?: LocalizedText;
  readonly autocomplete?: AutofillToken;
  readonly initial?: string | number | boolean;
  readonly choices?: Readonly<Record<string, LocalizedText>>;
}

const initialOf = (initial: Written["initial"]): string => {
  if (initial === true) {
    return ON;
  }
  if (initial === false) {
    return "";
  }
  return String(initial ?? "");
};

/** @internal */
export const drawnOf =
  (form: string, schemas: Readonly<Record<string, unknown>>) =>
  (written: Written, name: string): Drawn => {
    const argument = pipe(
      Rec.get(schemas, name),
      Option.filter(Schema.isSchema),
      Option.flatMap(argumentOf),
      Option.getOrThrowWith(
        () =>
          new TypeError(
            `The ${form} has no input for ${name}. A form draws text, numbers, choices and switches. Pass any other value from the page.`,
          ),
      ),
    );
    return {
      argument,
      label: written.label,
      description: Option.fromUndefinedOr(written.description),
      placeholder: Option.fromUndefinedOr(written.placeholder),
      autocomplete: written.autocomplete ?? "off",
      initial: initialOf(written.initial),
      choices: written.choices ?? {},
    };
  };

/** @hime5 plover.command-form.edits */
type Edits = Readonly<Record<string, string>>;

/** @internal */
export const textsOf = ({ fields }: FormSpec, edits: Edits): Edits =>
  pipe(
    fields,
    Rec.map(({ initial }, name) =>
      pipe(
        Rec.get(edits, name),
        Option.getOrElse(() => initial),
      ),
    ),
  );

/** @internal */
export const changedIn = ({ fields }: FormSpec, edits: Edits): Edits =>
  pipe(
    edits,
    Rec.filter((text, name) =>
      pipe(
        Rec.get(fields, name),
        Option.exists(({ initial }) => initial !== text),
      ),
    ),
  );

/** @internal */
export const validated = (
  spec: FormSpec,
  edits: Edits,
  submitted: boolean,
): Validation.Validated<Edits> => {
  const form = Validation.make(
    pipe(
      spec.fields,
      Rec.map(({ argument }) => argument.options),
    ),
  );
  return form.validate({ ...form.init(textsOf(spec, edits)), submitted });
};

/** @internal */
export const errorIn = (
  { fields }: Validation.Validated<Edits>,
  name: string,
): Option.Option<string> =>
  pipe(
    Rec.get(fields, name),
    Option.filter((field) => Predicate.isTagged(field, "Invalid")),
    Option.map(({ errors: [first] }) => first),
  );

/** @internal */
export const valuesOf = ({ fields }: FormSpec, texts: Edits): Readonly<Record<string, unknown>> =>
  pipe(
    fields,
    Rec.map(({ argument, initial }, name) =>
      pipe(
        Rec.get(texts, name),
        Option.getOrElse(() => initial),
        argument.valueOf,
      ),
    ),
    Rec.getSomes,
  );

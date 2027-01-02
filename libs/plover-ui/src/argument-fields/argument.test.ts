import { lineSchema, linesSchema } from "@r_masseater/plover-model/bounded-text";
import { verbatim } from "@r_masseater/plover-model/i18n";
import { Option, Record as Rec, Schema, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { argumentOf } from "./argument.ts";
import { errorIn, validated, valuesOf } from "./form-spec.ts";
import type { FormSpec } from "./form-spec.ts";

/** @hime5 plover.command-form.argument.test.longest */
const LONGEST = 5;

/** @hime5 plover.command-form.argument.test.args */
const ARGS = {
  title: lineSchema({ max: LONGEST }),
  note: Schema.NullOr(linesSchema({ max: LONGEST })),
  count: Schema.Int,
  tone: Schema.Literals(["soft", "loud"]),
  pinned: Schema.Boolean,
};

/** @hime5 plover.command-form.argument.test.spec */
const SPEC: FormSpec = {
  key: "Save",
  submit: verbatim("Save"),
  marks: {},
  fields: pipe(
    ARGS,
    Rec.map((schema) =>
      pipe(
        argumentOf(schema),
        Option.map((argument) => ({
          argument,
          label: verbatim("label"),
          description: Option.none(),
          placeholder: Option.none(),
          autocomplete: "off" as const,
          initial: "",
          choices: {},
        })),
      ),
    ),
    Rec.getSomes,
  ),
};

const errorsOf = (texts: Readonly<Record<string, string>>): Readonly<Record<string, string>> => {
  const checked = validated(SPEC, texts, true);
  return pipe(
    SPEC.fields,
    Rec.map((_drawn, name) => errorIn(checked, name)),
    Rec.getSomes,
  );
};

test("each input takes its kind, its need and its errors from the schema of the argument", () => {
  const kinds = pipe(
    SPEC.fields,
    Rec.map(({ argument: { kind, required } }) => [kind, required]),
  );

  expect(kinds).toStrictEqual({
    title: ["line", true],
    note: ["lines", false],
    count: ["number", true],
    tone: ["choice", true],
    pinned: ["switch", false],
  });
  expect(Rec.keys(errorsOf({}))).toStrictEqual(["title", "count", "tone"]);
  expect(Rec.keys(errorsOf({ title: "sixsix", count: "1.5", tone: "shy" }))).toStrictEqual([
    "title",
    "count",
    "tone",
  ]);
});

test("a form that passes sends values its command accepts", () => {
  const texts = { title: "milk", count: "2", tone: "loud", pinned: "on" };
  const values = valuesOf(SPEC, texts);

  expect(errorsOf(texts)).toStrictEqual({});
  expect(values).toStrictEqual({
    title: "milk",
    note: Option.getOrNull(Option.none()),
    count: 2,
    tone: "loud",
    pinned: true,
  });
  expect(Schema.is(Schema.Struct(ARGS))(values)).toBe(true);
});

test("an enum is a choice of its values, as a union of literals is", () => {
  const choice = pipe(
    Schema.Enum({ waiting: "waiting", shipped: "shipped" }),
    Schema.optionalKey,
    argumentOf,
  );

  expect(
    pipe(
      choice,
      Option.map(({ kind, choices }) => ({ kind, choices })),
    ),
  ).toStrictEqual(Option.some({ kind: "choice", choices: ["waiting", "shipped"] }));
});

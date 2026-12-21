import { verbatim } from "@r_masseater/plover-model/i18n/index.ts";
import { Effect, Option, Schema, String as Str, pipe } from "effect";
import { Html, HtmlServer } from "effect/ui/html";
import { expect, expectTypeOf, test } from "vite-plus/test";

import { Field, Input } from "./field.ts";

/** @hime5 plover.design-system.field.test.stateless */
const stateless = Html.component({
  name: "Stateless",
  props: Schema.Struct({}),
  model: Schema.Struct({}),
  message: Schema.Never,
});

type InputOptions = Parameters<typeof Input>[typeof OPTIONS];

/** @hime5 plover.design-system.field.test.options */
const OPTIONS = 1;

/** @hime5 plover.design-system.field.test.label */
const LABEL = verbatim("Title");

/** @hime5 plover.design-system.field.test.invalid */
const Invalid = stateless.make({
  init: () => ({}),
  update: (step) => step.model,
  view: (html) =>
    Field(html, {
      label: LABEL,
      description: Option.none(),
      error: Option.some(verbatim("Enter a title")),
      control: (control) => Input(html, { label: control, autocomplete: "off", value: "" }),
    }),
});

test("an input needs a name and an autofill token, and a field marks its input invalid with the error", () =>
  Effect.gen(function* rendered() {
    expectTypeOf<{
      label: typeof LABEL;
      autocomplete: "off";
      value: "";
    }>().toExtend<InputOptions>();
    expectTypeOf<{ value: "" }>().not.toExtend<InputOptions>();

    const invalid = yield* HtmlServer.renderToHtml(Invalid, {});

    expect({
      invalid: pipe(invalid.html, Str.includes('aria-invalid="true"')),
      error: pipe(invalid.html, Str.includes("Enter a title")),
    }).toStrictEqual({ invalid: true, error: true });
  }).pipe(Effect.runPromise));

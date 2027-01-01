import { lineSchema } from "@r_masseater/plover-model/bounded-text";
import { verbatim } from "@r_masseater/plover-model/i18n";
import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import type { Router, View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { expectTypeOf, test } from "vite-plus/test";

import { CommandForm } from "./command-form.ts";
import type { ArgumentFields, ArgumentOptions } from "./command-form.ts";

/** @hime5 plover.command-form.test.save */
const Save = Command.make(
  "Save",
  {
    args: {
      id: Schema.Int,
      title: lineSchema({ max: 5 }),
      tone: Schema.Literals(["calm", "loud"]),
    },
  },
  () => Effect.succeed("saved"),
);

/** @hime5 plover.command-form.test.form */
type Form = View.Content<string, Router.Router | Router.Retry>;

/** @hime5 plover.command-form.test.label */
const label = verbatim("label");

/** @hime5 plover.command-form.test.worded */
const worded = { label };

/** @hime5 plover.command-form.test.tone */
const tone = { label, choices: { calm: label, loud: label } };

type Saved = Command.Definition.Args<typeof Save>;

/** @hime5 plover.command-form.test.drawn */
interface Drawn {
  readonly title: typeof worded;
  readonly tone: typeof tone;
}

type Options = Parameters<typeof CommandForm<string, Saved, never, Drawn>>[1];

const whole = (html: Html.H<string>): Form =>
  CommandForm(html, {
    command: Save,
    submit: label,
    onSubmit: () => "sent",
    given: { id: 1 },
    fields: { title: worded, tone },
  });

test("the type check refuses a form that leaves an argument out or draws one the command lacks", () => {
  expectTypeOf(whole).returns.toEqualTypeOf<Form>();
  expectTypeOf<Options["given"]>().toEqualTypeOf<Pick<Saved, "id">>();
  expectTypeOf<Omit<Options, "given">>().not.toExtend<Options>();
  expectTypeOf<keyof ArgumentFields<Saved>>().toEqualTypeOf<"id" | "title" | "tone">();
  expectTypeOf<typeof worded>().toExtend<ArgumentOptions<Saved["title"]>>();
  expectTypeOf<typeof tone>().toExtend<ArgumentOptions<Saved["tone"]>>();
  expectTypeOf<typeof worded>().not.toExtend<ArgumentOptions<Saved["tone"]>>();
});

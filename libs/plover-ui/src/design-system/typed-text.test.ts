// @vitest-environment happy-dom
import { verbatim } from "@r_masseater/plover-model/i18n/index.ts";
import { Array as Arr, Effect, Schema, pipe } from "effect";
import { BrowserHost, Html } from "effect/ui/html";
import { expect, test } from "vite-plus/test";

import { Input } from "./field.ts";

/** @hime5 plover.design-system.typed-text.test.given */
const GIVEN = "plover";

/** @hime5 plover.design-system.typed-text.test.typed */
const TYPED = "effect";

/** @hime5 plover.design-system.typed-text.test.keyword */
const Keyword = Html.component({
  name: "Keyword",
  props: Schema.Struct({}),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: (step) => step.model,
  view: (html) =>
    Input(html, {
      label: verbatim("Keyword"),
      autocomplete: "off",
      name: "keyword",
      value: GIVEN,
    }),
});

/** @hime5 plover.design-system.typed-text.test.next-frame */
const nextFrame = Effect.callback<number>((resume) => {
  requestAnimationFrame((time) => {
    resume(Effect.succeed(time));
  });
});

const inputs = (): readonly HTMLInputElement[] =>
  Arr.fromIterable(document.querySelectorAll("input"));

const values = (): readonly string[] =>
  pipe(
    inputs(),
    Arr.map((input) => input.value),
  );

const typeInto = (input: HTMLInputElement): void => {
  input.value = TYPED;
  input.dispatchEvent(new Event("input", { bubbles: true }));
};

test("an input without onUpdate starts with its value and keeps what a person types", () =>
  Effect.gen(function* typed() {
    yield* BrowserHost.mountEffect(Keyword, {}, document.body);

    expect(values()).toStrictEqual([GIVEN]);

    for (const input of inputs()) {
      typeInto(input);
    }
    yield* nextFrame;
    yield* nextFrame;

    expect(values()).toStrictEqual([TYPED]);
  }).pipe(Effect.scoped, Effect.runPromise));

// @vitest-environment happy-dom
import { makeAgent } from "@r_masseater/dorvelin/agent";
import { verbatim } from "@r_masseater/plover-model/i18n";
import { Array as Arr, Effect, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";
import { BrowserHost, Html } from "effect/ui/html";
import { expect, test } from "vite-plus/test";

import { NativeSelect } from "./native-controls.ts";

/** @hime5 plover.operable.test.message */
const Message = UiSchema.TaggedEnum({ Picked: { value: Schema.String } });

/** @hime5 plover.operable.test.picker */
const Picker = Html.component({
  name: "Picker",
  model: Schema.Struct({ value: Schema.String }),
  message: Message,
}).make({
  init: () => ({ value: "tea" }),
  update: { Picked: (_step, { value }) => ({ value }) },
  view: (html, { value }) =>
    NativeSelect(html, { label: verbatim("Drink") })
      .value(value)
      .on("change", (picked) => Message.Picked({ value: picked.value }))
      .children(
        html.option.attr("value", "tea").children("Tea"),
        html.option.attr("value", "water").children("Water"),
        html.option.attrs({ value: "juice", disabled: "" }).children("Juice"),
        html.optgroup
          .attrs({ label: "Closed", disabled: "" })
          .children(html.option.attr("value", "coffee").children("Coffee")),
      ),
});

test("an agent picks only the options that a person can pick, and keeps the value otherwise", () =>
  Effect.gen(function* picking() {
    yield* BrowserHost.mountEffect(Picker, {}, document.body);
    const agent = makeAgent();
    const shown = Effect.sync(() =>
      pipe(
        Arr.fromIterable(document.querySelectorAll("select")),
        Arr.map(({ value }) => value),
        Arr.join(" "),
      ),
    );

    const outcomes = yield* Effect.forEach(
      ["cola", "juice", "coffee", "water"],
      (value) =>
        pipe(
          agent.act({ steps: [{ part: "Drink", value }] }),
          Effect.zip(shown),
          Effect.map(([{ steps }, kept]) => [
            pipe(
              steps,
              Arr.map(({ outcome }) => outcome),
            ),
            kept,
          ]),
        ),
      { concurrency: 1 },
    );

    expect(outcomes).toStrictEqual([
      [["invalid"], "tea"],
      [["invalid"], "tea"],
      [["invalid"], "tea"],
      [["done"], "water"],
    ]);
  }).pipe(Effect.scoped, Effect.runPromise));

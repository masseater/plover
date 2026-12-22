import { Array as Arr, Redacted, pipe } from "effect";
import { OTPFieldEvents } from "effect/ui/kit";

import { ONE } from "#/numbers.ts";
import { OTPField } from "#/otp-field/index.ts";
import { PasswordInput } from "#/password-input/index.ts";
import { scene, unheard } from "#/stage/scene.ts";
import { TextInput, TextInputEvents } from "#/text-input/index.ts";

/** @hime5 dorvelin.stage.text-input */
const textInput = scene({
  init: { value: "Ada", sent: "" },
  view: (html, { value, sent }, set) =>
    TextInput(html, {
      props: { value, submitKey: "enter" },
      onEmit: (event) =>
        TextInputEvents.match(event, {
          Updated: (typed) => set({ value: typed.value }),
          Submitted: (kept) => set({ sent: kept.value }),
        }),
      view: ({ input, clear }) => {
        const field = input(html.input.attr("aria-label", "Name"));
        return html.div.children(
          field,
          clear(html.button.children("Clear")),
          html.output.children(sent),
        );
      },
    }),
});

/** @hime5 dorvelin.stage.text-area */
const textArea = scene({
  init: { value: "One line", sent: "" },
  view: (html, { value, sent }, set) =>
    TextInput(html, {
      props: { value, submitKey: "mod+enter" },
      onEmit: (event) =>
        TextInputEvents.match(event, {
          Updated: (typed) => set({ value: typed.value }),
          Submitted: (kept) => set({ sent: kept.value }),
        }),
      view: ({ textarea }) => {
        const field = textarea(html.textarea.attr("aria-label", "Note"));
        return html.div.children(field, html.output.children(sent));
      },
    }),
});

/** @hime5 dorvelin.stage.password */
const password = scene({
  init: { value: Redacted.make("hunter2") },
  view: (html, { value }, set) =>
    PasswordInput(html, {
      props: { value },
      onEmit: { Updated: (typed) => set({ value: typed.value }) },
      view: ({ input, toggle }) => {
        const field = input(html.input.attr("aria-label", "Password"));
        return html.div.children(field, toggle(html.button.children("*")));
      },
    }),
});

/** @hime5 dorvelin.stage.code-length */
const CODE_LENGTH = 4;

/** @hime5 dorvelin.stage.otp */
const otp = scene({
  init: { value: Redacted.make(""), done: "" },
  view: (html, { value, done }, set) =>
    OTPField(html, {
      props: { value, length: CODE_LENGTH, pattern: "[a-f0-9]" },
      onEmit: (event) =>
        OTPFieldEvents.matchOrElse(
          event,
          {
            Updated: (typed) => set({ value: typed.value }),
            Completed: () => set({ done: "complete" }),
          },
          unheard,
        ),
      view: ({ root, input }) => {
        const boxes = pipe(
          Arr.range(ONE, CODE_LENGTH),
          Arr.map((place) => {
            const box = html.input.attr("aria-label", `Digit ${place}`);
            return input({ element: box, index: place - ONE });
          }),
        );
        const code = root(html.div.attr("aria-label", "Code").children(...boxes));
        return html.div.children(code, html.output.children(done));
      },
    }),
});

/** @hime5 dorvelin.stage.fields */
export const FIELDS = {
  textInput,
  textArea,
  password,
  otp,
} as const;

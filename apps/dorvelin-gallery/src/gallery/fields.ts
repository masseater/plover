import { submitKeySchema, OTPField, PasswordInput, TextInput } from "@r_masseater/dorvelin";
import { Function, Array as Arr, Redacted, pipe } from "effect";
import { OTPFieldEvents } from "effect/ui/kit";

import { COUNT_START, PLACE_STEP } from "./numbers.ts";
import { scene } from "./scene.ts";

/** @hime5 dorvelin-gallery.typing */
interface Typing {
  readonly value: string;
  readonly sent: string;
}

/** @hime5 dorvelin-gallery.typed-value */
interface TypedValue {
  readonly value: string;
}

const typing = <Msg>(
  set: (next: Partial<Typing>) => Msg,
): Readonly<Record<"Updated" | "Submitted", (typed: TypedValue) => Msg>> => ({
  Updated: ({ value }) => set({ value }),
  Submitted: ({ value }) => set({ sent: value }),
});

const textInput = scene({
  init: { value: "Ada", sent: "" },
  view: (html, { value, sent }, set) =>
    TextInput(html, {
      props: { value, submitKey: submitKeySchema().enums.enter },
      onEmit: typing(set),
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

const textArea = scene({
  init: { value: "One line", sent: "" },
  view: (html, { value, sent }, set) =>
    TextInput(html, {
      props: { value, submitKey: submitKeySchema().enums.modEnter },
      onEmit: typing(set),
      view: ({ textarea }) => {
        const field = textarea(html.textarea.attr("aria-label", "Note"));
        return html.div.children(field, html.output.children(sent));
      },
    }),
});

const password = scene({
  init: { value: Redacted.make("given by the app") },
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

/** @hime5 dorvelin-gallery.code-length */
const CODE_LENGTH = 4;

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
          Function.constUndefined,
        ),
      view: ({ root, input }) => {
        const boxes = pipe(
          Arr.range(COUNT_START, CODE_LENGTH),
          Arr.map((place) => {
            const box = html.input.attr("aria-label", `Digit ${place}`);
            return input({ element: box, index: place - PLACE_STEP });
          }),
        );
        const code = root(html.div.attr("aria-label", "Code").children(...boxes));
        return html.div.children(code, html.output.children(done));
      },
    }),
});

/** @hime5 dorvelin-gallery.fields */
export const FIELDS = {
  textInput,
  textArea,
  password,
  otp,
} as const;

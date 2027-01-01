import { verbatim } from "@r_masseater/plover-model/i18n";
import { Array as Arr, Option, Record as Rec, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Checkbox } from "#/draw-parts/index.ts";
import type { FieldControl } from "#/forms/field.ts";
import { Field, Input, NativeSelect, SelectOption, TextArea } from "#/forms/index.ts";

import { ON } from "./argument.ts";
import type { Drawn } from "./form-spec.ts";

/** @hime5 plover.command-form.shown */
interface Shown<Msg> {
  readonly name: string;
  readonly drawn: Drawn;
  readonly text: string;
  readonly error: Option.Option<string>;
  readonly onUpdate: (text: string) => Msg;
}

const textOf = (checked: boolean): string => {
  if (checked) {
    return ON;
  }
  return "";
};

const choiceControl = <Msg>(
  html: Html.H<Msg>,
  { name, drawn, text, onUpdate }: Shown<Msg>,
  label: FieldControl,
): View.Content<Msg> => {
  const offered = pipe(
    drawn.argument.choices,
    Arr.map((value) => {
      const shown = pipe(
        Rec.get(drawn.choices, value),
        Option.getOrElse(() => verbatim(value)),
      );
      return SelectOption(html, { value, selected: value === text }).children(shown);
    }),
  );
  return NativeSelect(html, { label, name })
    .on("change", ({ value }) => onUpdate(value))
    .children(SelectOption(html, { value: "", selected: text === "" }), ...offered);
};

const textControl = <Msg>(
  html: Html.H<Msg>,
  { name, drawn, text, onUpdate }: Shown<Msg>,
  label: FieldControl,
): View.Content<Msg> => {
  const { argument, autocomplete, placeholder } = drawn;
  const shared = { label, name, value: text, required: argument.required, onUpdate };
  if (argument.kind === "lines") {
    return TextArea(html, shared);
  }
  const hint = Option.match(placeholder, {
    onNone: () => ({}),
    onSome: (found) => ({ placeholder: found }),
  });
  if (argument.kind === "number") {
    return Input(html, { ...shared, ...hint, autocomplete, kind: "number" }).attr("step", "any");
  }
  return Input(html, { ...shared, ...hint, autocomplete });
};

/** @internal */
export const ArgumentField = <Msg>(html: Html.H<Msg>, shown: Shown<Msg>): View.Content<Msg> => {
  const { name, drawn, text, error, onUpdate } = shown;
  if (drawn.argument.kind === "switch") {
    return Checkbox(html, {
      key: name,
      props: { checked: text === ON },
      onEmit: { Toggled: ({ checked }) => onUpdate(textOf(checked)) },
      view: ({ root }) => html.label.children(root(html.button), drawn.label),
    });
  }
  return Field(html, {
    key: name,
    label: drawn.label,
    description: drawn.description,
    error: error.pipe(Option.map((found) => verbatim(found))),
    dirty: text !== drawn.initial,
    control: (control) => {
      if (drawn.argument.kind === "choice") {
        return choiceControl(html, shown, control);
      }
      return textControl(html, shown, control);
    },
  });
};

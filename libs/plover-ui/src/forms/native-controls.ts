import { Option } from "effect";
import type { Html } from "effect/ui/html";

import { flagged, styled } from "#/mark-element/index.ts";
import type { HtmlElement, VoidHtmlElement } from "#/mark-element/index.ts";

import { named } from "./field.ts";
import type { Labelled } from "./field.ts";
import { operable } from "./operable.ts";

/** @stability experimental */
export const TextArea = operable(
  "text-area",
  <Msg>(
    html: Html.H<Msg>,
    options: Readonly<{
      label: Labelled;
      value: string;
      name?: string;
      required?: boolean;
      onUpdate?: ((value: string) => Msg) | undefined;
    }>,
  ): VoidHtmlElement<Msg, "textarea"> => {
    const { onUpdate } = options;
    const area = styled(named(html.textarea, options.label), "textarea")
      .attrs({ name: options.name, required: Option.getOrUndefined(flagged(options.required)) })
      .value(options.value);
    return Option.match(Option.fromUndefinedOr(onUpdate), {
      onNone: () => area,
      onSome: (updated) => area.on("input", ({ value }) => updated(value)),
    });
  },
);

/** @stability experimental */
export const NativeSelect = operable(
  "native-select",
  <Msg>(
    html: Html.H<Msg>,
    options: Readonly<{ label: Labelled; name?: string }>,
  ): HtmlElement<Msg, "select"> => {
    const element: HtmlElement<Msg, "select"> = html.select.attrs({ name: options.name });
    return styled(named(element, options.label), "native-select");
  },
);

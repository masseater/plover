import type { LocalizedText } from "@r_masseater/plover-model/i18n/index.ts";
import { Option, Predicate, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { CircleAlert } from "lucide";

import { flagged, styled } from "./attributed.ts";
import type { HtmlElement, VoidHtmlElement } from "./element.ts";
import { Icon } from "./icon.ts";
import { FieldFrame, InputPart } from "./kit.ts";
import { Stack } from "./layout.ts";

/**
 * @hime5 plover.design-system.field.control-tag
 * @stability experimental
 */
export type ControlTag = "input" | "select" | "textarea" | "button";

/**
 * @hime5 plover.design-system.field.field-control
 * @stability experimental
 */
export interface FieldControl {
  readonly _tag: "FieldControl";
  readonly part: View.Part<ControlTag, []>;
}

/**
 * @hime5 plover.design-system.field.labelled
 * @stability experimental
 */
export type Labelled = LocalizedText | FieldControl;

/** @hime5 plover.design-system.field.autofill-token */
export type AutofillToken = Exclude<AutoFill, "" | "on">;

/** @hime5 plover.design-system.field.input-kind */
export type InputKind = "text" | "search" | "email" | "url" | "tel" | "password" | "number";

/** @internal */
export const named = <
  Element extends {
    readonly "~Tag"?: ControlTag | undefined;
    readonly attr: (name: string, value: string) => Element;
  },
>(
  element: Element,
  label: Labelled,
): Element => {
  if (Predicate.isString(label)) {
    return element.attr("aria-label", label);
  }
  return label.part(element);
};

/** @stability experimental */
export const Input = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{
    label: Labelled;
    autocomplete: AutofillToken;
    value: string;
    kind?: InputKind;
    name?: string;
    placeholder?: LocalizedText;
    required?: boolean;
    onUpdate?: ((value: string) => Msg) | undefined;
  }>,
): VoidHtmlElement<Msg, "input"> => {
  const { onUpdate } = options;
  const element: VoidHtmlElement<Msg, "input"> = named(html.input, options.label).attrs({
    type: options.kind ?? "text",
    autocomplete: options.autocomplete,
    name: options.name,
    placeholder: options.placeholder,
    required: flagged(options.required),
  });
  return InputPart(html, {
    element,
    props: { value: options.value },
    onUpdate: onUpdate && (({ value }): Msg => onUpdate(value)),
  });
};

/** @stability experimental */
export const HiddenInput = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ name: string; value: string }>,
): VoidHtmlElement<Msg, "input"> =>
  html.input.key(options.name).attrs({ type: "hidden", name: options.name }).value(options.value);

const errorOf = <Msg>(
  html: Html.H<Msg>,
  error: Option.Option<LocalizedText>,
  show: <Element extends View.PartTarget<string>>(
    element: Element,
  ) => ReturnType<Element["attr"]> | undefined,
): readonly View.Content<Msg>[] =>
  Option.match(error, {
    onNone: () => [],
    onSome: (text) => {
      const drawn = show(html.p);
      return pipe(
        Option.fromNullishOr(drawn),
        Option.map((shown) => shown.children(Icon(html, { node: CircleAlert }), text)),
        Option.toArray,
      );
    },
  });

/** @stability experimental */
export const Field = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{
    label: LocalizedText;
    description: Option.Option<LocalizedText>;
    error: Option.Option<LocalizedText>;
    dirty?: boolean;
    control: (control: FieldControl) => View.Content<Msg>;
  }>,
): View.Content<Msg> =>
  FieldFrame(html, {
    props: {
      invalid: Option.isSome(options.error),
      described: Option.isSome(options.description),
      dirty: options.dirty,
    },
    view: (field) =>
      Stack(field.root(html.div), { gap: "xs" }).children(
        field.label(html.label).children(options.label),
        options.control({ _tag: "FieldControl", part: field.control }),
        ...Option.match(options.description, {
          onNone: () => [],
          onSome: (text) => [field.description(html.p).children(text)],
        }),
        ...errorOf(html, options.error, field.error),
      ),
  });

/** @stability experimental */
export const TextArea = <Msg>(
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
  const area = named(styled(html.textarea, "textarea"), options.label)
    .attrs({ name: options.name, required: flagged(options.required) })
    .value(options.value);
  return Option.match(Option.fromUndefinedOr(onUpdate), {
    onNone: () => area,
    onSome: (updated) => area.on("input", ({ value }) => updated(value)),
  });
};

/** @stability experimental */
export const NativeSelect = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ label: Labelled; name?: string }>,
): HtmlElement<Msg, "select"> =>
  named(styled(html.select, "native-select"), options.label).attrs({ name: options.name });

import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import { Option, Redacted } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { FileUp } from "lucide";

import { Icon } from "#/draw-icon/index.ts";
import { Form } from "#/draw-parts/index.ts";
import { flagged, styled } from "#/mark-element/index.ts";
import type { HtmlElement } from "#/mark-element/index.ts";

import { Field, Input } from "./field.ts";

/** @stability experimental */
export const SearchForm = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ action: string }>,
): HtmlElement<Msg, "form"> =>
  styled(html.form, "search-form", { action: options.action, method: "get" });

/** @stability experimental */
export const FilterForm = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ onSubmit: Msg; children: View.Children<Msg, never> }>,
): View.Content<Msg> =>
  Form(html, {
    onEmit: () => options.onSubmit,
    view: (form) => form.root(styled(html.form, "search-form")).children(...options.children),
  });

/** @stability experimental */
export const SelectOption = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ value: string; selected?: boolean }>,
): HtmlElement<Msg, "option"> =>
  styled(html.option, "select-option", {
    value: options.value,
    selected: flagged(options.selected),
  });

/** @stability experimental */
export const FileButton = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{
    label: LocalizedText;
    accept: Option.Option<string>;
    onChoose: (files: readonly File[]) => Msg;
  }>,
): HtmlElement<Msg, "label"> => {
  const input = styled(html.input, "file-input", {
    "data-visually-hidden": "",
    type: "file",
    accept: Option.getOrUndefined(options.accept),
  })
    .value("")
    .on("change", ({ files }) => options.onChoose(files));
  return styled(html.label, "button", { "data-variant": "outline" }).children(
    Icon(html, { node: FileUp }),
    options.label,
    input,
  );
};

/** @stability experimental */
export const ApiKeyInput = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{
    label: LocalizedText;
    apiKey: Redacted.Redacted;
    onChange: (apiKey: Redacted.Redacted) => Msg;
  }>,
): View.Content<Msg> =>
  Field(html, {
    label: options.label,
    description: Option.none(),
    error: Option.none(),
    control: (control) =>
      Input(html, {
        label: control,
        kind: "password",
        autocomplete: "off",
        value: Redacted.value(options.apiKey),
        onUpdate: (value) => options.onChange(Redacted.make(value)),
      }),
  });

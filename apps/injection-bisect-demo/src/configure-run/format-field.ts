import { verbatim } from "@masseater.dev/plover";
import type { LocalizedText } from "@masseater.dev/plover";
import { NativeSelect, SelectOption } from "@masseater.dev/plover/ui";
import type { HtmlElement } from "@masseater.dev/plover/ui";
import { formatsOf } from "@r_masseater/injection-bisect";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";

/** @hime5 injection-bisect-demo.format-field.text-formats */
const TEXT_FORMATS = formatsOf({ readers: [] });

const [AUTO_FORMAT] = TEXT_FORMATS;

const labelOf = (format: string): LocalizedText => {
  if (format === AUTO_FORMAT) {
    return messages.text("auto");
  }
  return verbatim(format);
};

/** @stability experimental */
export const FormatField = <Msg>({
  html,
  format,
  onChange,
}: Readonly<{
  html: Html.H<Msg>;
  format: string;
  onChange: (format: string) => Msg;
}>): HtmlElement<Msg, "select"> =>
  NativeSelect(html)
    .attr("aria-label", messages.text("format"))
    .value(format)
    .on("change", ({ value }) => onChange(value))
    .children(
      pipe(
        TEXT_FORMATS,
        Arr.map((id) => SelectOption(html, { value: id }).key(id).children(labelOf(id))),
      ),
    );

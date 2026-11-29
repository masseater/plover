import type { Html } from "@effect/ui/html";
import { NativeSelect } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import { formatsOf } from "@r_masseater/injection-bisect";
import { Array as Arr, pipe } from "effect";

import { COPY } from "#/shared/config/index.ts";

const TEXT_FORMATS = formatsOf({ readers: [] });

const [AUTO_FORMAT] = TEXT_FORMATS;

const labelOf = (format: string): string => {
  if (format === AUTO_FORMAT) {
    return COPY.auto;
  }
  return format;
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
    .attr("aria-label", COPY.format)
    .value(format)
    .on("change", ({ value }) => onChange(value))
    .children(
      pipe(
        TEXT_FORMATS,
        Arr.map((id) => html.option.key(id).attr("value", id).children(labelOf(id))),
      ),
    );

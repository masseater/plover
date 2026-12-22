import { verbatim } from "@r_masseater/plover";
import { NativeSelect, SelectOption } from "@r_masseater/plover/ui";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";
import { data as TEXT_FORMATS } from "virtual:injection-bisect-demo/text-formats";

import { messages } from "#/config/index.ts";

type LocalizedText = ReturnType<typeof verbatim>;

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
}>): ReturnType<Html.H<Msg>["select"]["attr"]> =>
  NativeSelect(html, { label: messages.text("format") })
    .value(format)
    .on("change", ({ value }) => onChange(value))
    .children(
      pipe(
        TEXT_FORMATS,
        Arr.map((id) => SelectOption(html, { value: id }).key(id).children(labelOf(id))),
      ),
    );

import { verbatim } from "@masseater.dev/plover";
import { NativeSelect, SelectOption, Text } from "@masseater.dev/plover/ui";
import type { HtmlElement } from "@masseater.dev/plover/ui";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";
import { MODELS } from "#/inspection/index.ts";

/** @stability experimental */
export const ModelField = <Msg>({
  html,
  model,
  onChange,
}: Readonly<{
  html: Html.H<Msg>;
  model: string;
  onChange: (model: string) => Msg;
}>): HtmlElement<Msg, "select"> =>
  Text(NativeSelect(html), { mono: true })
    .attr("aria-label", messages.text("model"))
    .value(model)
    .on("change", ({ value }) => onChange(value))
    .children(
      pipe(
        MODELS,
        Arr.map((id) =>
          SelectOption(html, { value: id }).key(id).attr("translate", "no").children(verbatim(id)),
        ),
      ),
    );

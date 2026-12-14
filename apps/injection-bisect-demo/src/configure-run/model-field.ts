import { NativeSelect } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import { verbatim } from "@masseater.dev/plover";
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
  NativeSelect(html)
    .class("font-mono")
    .attr("aria-label", messages.text("model"))
    .value(model)
    .on("change", ({ value }) => onChange(value))
    .children(
      pipe(
        MODELS,
        Arr.map((id) =>
          html.option.key(id).attrs({ value: id, translate: "no" }).children(verbatim(id)),
        ),
      ),
    );

import type { Html } from "@effect/ui/html";
import { NativeSelect } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import { Array as Arr, pipe } from "effect";

import { MODELS } from "#/entities/inspection/index.ts";
import { COPY } from "#/shared/config/index.ts";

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
    .attr("aria-label", COPY.model)
    .value(model)
    .on("change", ({ value }) => onChange(value))
    .children(
      pipe(
        MODELS,
        Arr.map((id) => html.option.key(id).attr("value", id).children(id)),
      ),
    );

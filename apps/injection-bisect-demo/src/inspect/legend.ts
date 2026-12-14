import type { HtmlElement } from "@masseater.dev/effect-ui";
import type { LocalizedText } from "@masseater.dev/plover";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";
import type { Tone } from "#/inspection/index.ts";

import { ANSWER_CLASS, TONE_CLASS } from "./tone.ts";

const items = (): readonly (readonly [Tone, LocalizedText])[] => [
  ["pending", messages.text("legendPending")],
  ["hit", messages.text("legendHit")],
  ["miss", messages.text("legendMiss")],
  ["injection", messages.text("regions")],
];

/** @hime5 injection-bisect-demo.legend.item-class */
const ITEM_CLASS = "flex items-center gap-1.5";

/** @stability experimental */
export const Legend = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "ul"> => {
  const sample = messages.text("sample");
  return html.ul
    .class("text-muted-foreground flex flex-wrap gap-4 text-xs")
    .attr("role", "list")
    .children(
      pipe(
        items(),
        Arr.map(([tone, label]) =>
          html.li
            .key(tone)
            .class(ITEM_CLASS)
            .children(html.span.class("inline-block h-3 w-5", TONE_CLASS[tone]), label),
        ),
      ),
      html.li
        .class(ITEM_CLASS)
        .children(html.span.class(ANSWER_CLASS).children(sample), messages.text("answer")),
    );
};

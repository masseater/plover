import type { HtmlElement } from "@masseater.dev/effect-ui";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { COPY } from "#/config/index.ts";
import type { Tone } from "#/inspection/index.ts";

import { ANSWER_CLASS, TONE_CLASS } from "./tone.ts";

/** @hime5 injection-bisect-demo.legend.items */
const ITEMS: readonly (readonly [Tone, string])[] = [
  ["pending", COPY.legendPending],
  ["hit", COPY.legendHit],
  ["miss", COPY.legendMiss],
  ["injection", COPY.regions],
];

/** @hime5 injection-bisect-demo.legend.item-class */
const ITEM_CLASS = "flex items-center gap-1.5";

/** @stability experimental */
export const Legend = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "ul"> =>
  html.ul
    .class("text-muted-foreground flex flex-wrap gap-4 text-xs")
    .attr("role", "list")
    .children(
      pipe(
        ITEMS,
        Arr.map(([tone, label]) =>
          html.li
            .key(tone)
            .class(ITEM_CLASS)
            .children(html.span.class("inline-block h-3 w-5", TONE_CLASS[tone]), label),
        ),
      ),
      html.li
        .class(ITEM_CLASS)
        .children(html.span.class(ANSWER_CLASS).children(COPY.sample), COPY.answer),
    );

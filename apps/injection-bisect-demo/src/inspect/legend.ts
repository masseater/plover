import type { LocalizedText } from "@masseater.dev/plover";
import { List, Text } from "@masseater.dev/plover/ui";
import type { HtmlElement } from "@masseater.dev/plover/ui";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";
import type { Tone } from "#/inspection/index.ts";

import { highlighted } from "./tone.ts";

const items = (): readonly (readonly [Tone, LocalizedText])[] => [
  ["pending", messages.text("legendPending")],
  ["hit", messages.text("legendHit")],
  ["miss", messages.text("legendMiss")],
  ["injection", messages.text("regions")],
];

/** @stability experimental */
export const Legend = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "ul"> => {
  const entries = pipe(
    items(),
    Arr.map(([tone, label]) => {
      const mark = highlighted(html.span, { tone, answer: false }).children(label);
      return html.li.key(tone).children(mark);
    }),
  );
  const answer = highlighted(html.span, { tone: "none", answer: true }).children(
    messages.text("answer"),
  );
  return Text(List(html.ul, { inline: true, gap: "md" }), { size: "xs" }).children(
    entries,
    html.li.children(answer),
  );
};

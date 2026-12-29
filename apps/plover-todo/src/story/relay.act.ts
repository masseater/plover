import "./relay.css";
import { verbatim } from "@r_masseater/plover";
import { act, looped, scrolled } from "@r_masseater/plover/ui";
import { Array as Arr, pipe } from "effect";

import icon from "#/icon.svg";

/** @hime5 plover-todo.story.relay.cards */
const CARDS = ["Baton one", "Baton two"];

/**
 * @hime5 plover-todo.story.relay.beacon
 * @internal
 */
export const beacon = act({
  clock: looped("2 seconds"),
  stage: { width: { least: 48, most: 48 }, ratio: 1 },
  still: 0,
  view: (html) => html.img.class("beacon").attrs({ src: icon, alt: "", fetchpriority: "high" }),
});

/**
 * @hime5 plover-todo.story.relay.walker
 * @internal
 */
export const walker = act({
  clock: scrolled({ screens: 1 }),
  stage: { width: { least: 240, most: 960 }, height: { least: 160, most: 640 } },
  still: 0,
  view: (html) => html.img.class("walker").attrs({ src: icon, alt: "" }),
});

/**
 * @hime5 plover-todo.story.relay.field
 * @internal
 */
export const field = act({
  clock: scrolled({ screens: 2 }),
  still: 1,
  view: (html) => {
    const cards = pipe(
      CARDS,
      Arr.map((card) => html.li.class("card").children(html.span.children(verbatim(card)))),
    );
    return html.div.class("field").children(html.ul.class("cards").children(...cards));
  },
});

/**
 * @hime5 plover-todo.story.relay.shout
 * @internal
 */
export const shout = act({
  clock: scrolled({ screens: 1 }),
  stage: "cover",
  still: 0.5,
  view: (html) => html.div.class("shout").children(verbatim("Go!")),
});

import "./stage.css";
import { verbatim } from "@r_masseater/plover";
import { act, scrolled, timed } from "@r_masseater/plover/ui";
import { Array as Arr, pipe } from "effect";

import icon from "#/icon.svg";
import { messages } from "#/messages.ts";

import { countDown } from "./count-down.ts";
import { fall } from "./fall.ts";

/** @hime5 plover-todo.stage.letters */
const LETTERS = ["P", "L", "O", "V", "E", "R"];

/**
 * @stability experimental
 * @hime5 plover-todo.stage.stage-act.drop
 */
export const drop = act({
  clock: timed("4 seconds"),
  still: 1,
  view: (html) =>
    html.div.class("yard").children(
      html.span.class("sun"),
      html.span.class("ground"),
      ...pipe(
        LETTERS,
        Arr.map((letter) => html.span.class("block").children(verbatim(letter))),
      ),
      html.h1.class("title").children(messages.text("stage")),
    ),
  play: fall,
});

/**
 * @stability experimental
 * @hime5 plover-todo.stage.stage-act.climb
 */
export const climb = act({
  clock: scrolled({ screens: 3 }),
  still: 0.9,
  view: (html) =>
    html.div
      .class("sky")
      .children(
        html.span.class("back"),
        html.span.class("front"),
        html.img.class("mark").attrs({ src: icon, alt: "", fetchpriority: "high" }),
        html.p.class("count").children(verbatim("3")),
      ),
  play: countDown,
});

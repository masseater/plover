import "./broken.css";
import { verbatim } from "@r_masseater/plover-model/i18n";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { act, timed } from "#/ui.ts";

/** @hime5 plover.broken-acts.timing */
const TIMING = { clock: timed("1 second"), still: 1 };

/** @hime5 plover.broken-acts.long */
const LONG = "A sentence that is far too long to fit on one line of any phone in the world";

const boxed =
  (name: string) =>
  (html: Html.Tags<never>): View.Content<never> =>
    html.div.class("yard").children(html.span.class(`box ${name}`));

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.calm
 */
export const calm = act({ ...TIMING, view: boxed("calm") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.faint
 */
export const faint = act({
  ...TIMING,
  view: (html) =>
    html.div.class("yard").children(html.p.class("word faint").children(verbatim("Faint"))),
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.outside
 */
export const outside = act({
  ...TIMING,
  view: (html) => html.div.class("yard").children(html.p.class("word").children(verbatim(LONG))),
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.widening
 */
export const widening = act({ ...TIMING, view: boxed("widening") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.blurring
 */
export const blurring = act({ ...TIMING, view: boxed("blurring") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.strobing
 */
export const strobing = act({ ...TIMING, view: boxed("strobing") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.strange
 */
export const strange = act({ ...TIMING, view: boxed("strange") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.nocturnal
 */
export const nocturnal = act({ ...TIMING, view: boxed("nocturnal") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.moonlit
 */
export const moonlit = act({ ...TIMING, view: boxed("moonlit") });

const lined =
  (word: string) =>
  (html: Html.Tags<never>): View.Content<never> => {
    const words = html.em.class(word).children(html.b.children(verbatim("Line")));
    return html.div.class("yard").children(html.p.class("word underlined").children(words));
  };

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.lined-above
 */
export const linedAbove = act({ ...TIMING, view: lined("slanted") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.lined-twice
 */
export const linedTwice = act({ ...TIMING, view: lined("overlined") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.spaced
 */
export const spaced = act({ ...TIMING, view: boxed("ringed spaced") });

/** @hime5 plover.broken-acts.brief-span */
const BRIEF = { from: 0.4, to: 0.6 };

const flicked =
  (name: string) =>
  (root: HTMLElement, progress: () => number): void => {
    const [box = root] = root.children;
    const drawn = (): void => {
      const part = progress();
      box.classList.toggle(name, part > BRIEF.from && part < BRIEF.to);
      requestAnimationFrame(drawn);
    };
    drawn();
  };

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.passing
 */
export const passing = act({ ...TIMING, view: boxed("touched"), play: flicked("brief") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.ringed
 */
export const ringed = act({ ...TIMING, view: boxed("plain"), play: flicked("ringed") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.underlined
 */
export const underlined = act({
  ...TIMING,
  view: (html) => html.div.class("yard").children(html.p.class("word").children(verbatim("Line"))),
  play: flicked("underlined"),
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.sprouting
 */
export const sprouting = act({ ...TIMING, view: boxed("plain"), play: flicked("sprouting") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.turning
 */
export const turning = act({ ...TIMING, view: boxed("dotted"), play: flicked("turning") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.inheriting
 */
export const inheriting = act({ ...TIMING, view: boxed("inheriting") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.pulsing
 */
export const pulsing = act({ ...TIMING, view: boxed("pulsing") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.framed
 */
export const framed = act({ ...TIMING, view: boxed("framed") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.painted
 */
export const painted = act({
  ...TIMING,
  view: (html) => html.div.class("yard").children(html.canvas.class("box")),
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.stranger
 */
export const stranger = "not an act";

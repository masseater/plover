import "./broken.test.css";
import { verbatim } from "@r_masseater/plover-model/i18n";
import { Effect } from "effect";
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

const numbered = (html: Html.Tags<never>): View.Content<never> =>
  html.div.class("yard").children(html.span.class("box counted").attr("data-count", "1"));

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.counted
 */
export const counted = act({
  ...TIMING,
  view: numbered,
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.counting
 */
export const counting = act({
  ...TIMING,
  view: boxed("counted"),
  play: (root, progress) => {
    const drawn = (): void => {
      for (const box of root.querySelectorAll("span")) {
        box.dataset["count"] = String(Math.round(progress()));
      }
      requestAnimationFrame(drawn);
    };
    drawn();
  },
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.hollow
 */
export const hollow = act({ ...TIMING, view: boxed("hollow") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.fading
 */
export const fading = act({
  ...TIMING,
  view: (html) =>
    html.div.class("yard").children(html.span.class("box fading").attr("data-count", "1")),
});

const marked =
  (name: string) =>
  (html: Html.Tags<never>): View.Content<never> =>
    html.div.class("yard").children(html.span.class(`box counted ${name}`).attr("data-count", "1"));

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.swung
 */
export const swung = act({ ...TIMING, view: marked("swinging"), play: flicked("swung") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.entered
 */
export const entered = act({ ...TIMING, view: boxed("entering") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.chasing
 */
export const chasing = act({
  ...TIMING,
  view: boxed("chasing"),
  play: (root, progress) => {
    const drawn = (): void => {
      root.style.setProperty("--gone", `${progress()}`);
      requestAnimationFrame(drawn);
    };
    drawn();
  },
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.wiping
 */
export const wiping = act({ clock: timed("0.5 seconds"), still: 1, view: boxed("wiping") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.pressed
 */
export const pressed = act({ ...TIMING, view: boxed("pressed") });

/** @hime5 plover.broken-acts.src.broken.fading-in */
const FADING_IN = { opacity: ["0", "1"] };

/** @hime5 plover.broken-acts.src.broken.short */
const SHORT = 200;

/** @hime5 plover.broken-acts.src.broken.blink */
const BLINK = 10;

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.relayed
 */
export const relayed = act({
  ...TIMING,
  view: boxed("relayed"),
  play: (root) => {
    const fade = root.animate(FADING_IN, SHORT);
    fade.addEventListener("finish", () => {
      if (root.classList.toggle("reversed")) {
        fade.reverse();
      } else {
        root.classList.add("blurring");
      }
    });
  },
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.forked
 */
export const forked = act({
  ...TIMING,
  view: boxed("forked"),
  play: (root) => {
    const blurred = Effect.sync(() => {
      root.classList.add("blurring");
    });
    const waited = Effect.promise(() => root.animate(FADING_IN, SHORT).finished);
    const later = Effect.forkChild(Effect.sleep(SHORT).pipe(Effect.andThen(blurred)));
    Effect.runFork(waited.pipe(Effect.andThen(later), Effect.andThen(Effect.never)));
  },
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.replayed
 */
export const replayed = act({
  ...TIMING,
  view: boxed("replayed"),
  play: (root) => {
    const slid = (on: boolean): Effect.Effect<void> =>
      Effect.sync(() => {
        root.classList.toggle("slid", on);
      });
    const off = slid(false).pipe(Effect.andThen(Effect.sleep(BLINK)));
    const on = slid(true).pipe(Effect.andThen(Effect.sleep(SHORT)));
    Effect.runFork(off.pipe(Effect.andThen(on), Effect.forever));
  },
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.halted
 */
export const halted = act({ ...TIMING, view: boxed("gliding"), play: flicked("halting") });

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.lengthened
 */
export const lengthened = act({
  ...TIMING,
  view: boxed("rushing"),
  play: (root, progress) => {
    const drawn = (): void => {
      root.classList.toggle("slow", progress() > BRIEF.from);
      requestAnimationFrame(drawn);
    };
    drawn();
  },
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.revived
 */
export const revived = act({
  ...TIMING,
  view: boxed("calm"),
  play: (root, progress) => {
    const [box = root] = root.children;
    const glide = box.animate({ translate: ["0", "30vw"] }, { duration: 1000, fill: "both" });
    const drawn = (): void => {
      const part = progress();
      if (part > BRIEF.from && part < BRIEF.to) {
        glide.cancel();
      } else if (glide.playState === "idle") {
        glide.startTime = document.timeline.currentTime;
      }
      requestAnimationFrame(drawn);
    };
    drawn();
  },
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.blanked
 */
export const blanked = act({
  ...TIMING,
  view: marked("blanked"),
  play: flicked("blank"),
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.retold
 */
export const retold = act({
  ...TIMING,
  view: marked("retold"),
  play: flicked("retelling"),
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.nested
 */
export const nested = act({
  ...TIMING,
  view: marked("nested"),
});

/**
 * @stability experimental
 * @hime5 plover.split-build.broken-acts.src.broken-act.stressed
 */
export const stressed = act({
  ...TIMING,
  view: (html) => {
    const words = html.em.children(verbatim("three"));
    const line = html.p
      .class("word wrapped")
      .children(verbatim("One two "), words, verbatim(" four"));
    return html.div.class("yard").children(line);
  },
  play: flicked("stressed"),
});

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

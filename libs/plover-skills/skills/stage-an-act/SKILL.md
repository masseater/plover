---
name: stage-an-act
description: >
  Use when a page of a plover app needs a look or a motion that the parts of `@r_masseater/plover/ui`
  cannot draw, such as a scroll-driven scene, a hero animation, a figure that moves over a part, or letters
  that fall and bounce, when a page is split into chapters that switch its parts with the scroll, or when
  the build stops with `[plover/acts]`: writing it in free CSS and JavaScript in a `*.act.ts` file,
  placing it with `Act`, timing it with `storyline` and `Cue`, and fixing what the build could not turn
  into CSS of the theme.
---

# stage-an-act

This skill exists to let an AI give a page a scene of its own, written in any CSS and JavaScript, while the app still ships only colors of the theme and motion that never lays out the page again.

An act is a scene written freely. When the app builds, plover plays the act in Google Chrome on dozens of screen sizes in light, records where every element is at each moment, and writes CSS that shows the same thing. The browser of a visitor gets that CSS, never the CSS or JavaScript of the act.

## Write the act

An act is a `foo.act.ts` file with a `foo.css` beside it. Files that only acts import, such as the physics of a bounce, are free of the design rules too.

```ts no-check
// src/home/intro.act.ts
import "./intro.css";
import { act, scrolled } from "@r_masseater/plover/ui";

import { messages } from "#/messages.ts";

export const intro = act({
  clock: scrolled({ screens: 3 }),
  still: 0.9,
  view: (html) =>
    html.div
      .class("sky")
      .children(html.span.class("sun"), html.h1.class("title").children(messages.text("welcome"))),
});
```

| Key     | Meaning                                                                                                                        |
| ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `clock` | What moves the act on, from the table below                                                                                    |
| `stage` | Optional. How large the act is, from the table below. Without it, the act fills the screen                                     |
| `still` | The moment, from 0 to 1, that is shown to a reader who asks for less motion, in print and, for a timed act, without JavaScript |
| `view`  | The elements, with `.class()` and any tag                                                                                      |
| `play`  | Optional `(root, progress) => void` that moves the elements with JavaScript. `progress()` is the place in the act from 0 to 1  |

| `clock`                    | The act                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------- |
| `scrolled({ screens: 3 })` | follows a scroll of three screens. One second of a CSS animation is one screen      |
| `timed("5 seconds")`       | plays once when seen                                                                |
| `looped("4 seconds")`      | plays again and again. Write one turn that ends where it starts, without `infinite` |

| `stage`                                                                   | The act                                                                                                                 |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `"screen"`                                                                | takes a place of its own in the page, as large as the screen                                                            |
| `"cover"`                                                                 | lies over the whole screen while it plays, and takes no place                                                           |
| `{ width: { least: 80, most: 240 }, ratio: 1 }`                           | is a box in the flow of the page, up to `most` pixels wide                                                              |
| `{ width: { least: 280, most: 1200 }, height: { least: 60, most: 420 } }` | lies over the element it is placed in. The sizes say how small and how large that element gets, so the build tries them |

- Give the root element `position: absolute; inset: 0`. Size everything by the screen, as in `40vmin`, `10%` or `max(16px, 4vmin)`, and in a box or over an element by `cqw` and `cqh`.
- A size may be one `min()`, `max()` or `clamp()`, or a sum of units. Give words a fixed width for each breakpoint. Where they wrap, give their box a fixed height too, so that it does not depend on where the lines break.
- Colors come from the theme: `var(--ds-primary)`, `var(--ds-fg)` or a `color-mix(in oklab, ...)` of two of them. Fonts are `var(--ds-font-body)` and `var(--ds-font-display)`.
- Ask only for the size of the screen in `@media` and `@container`. The act is recorded in light, and only the colors of the theme follow light and dark, so the build stops at `prefers-color-scheme`, `hover` and the like.
- Write CSS animations in plain seconds, without `animation-timeline`.
- `play` may use `requestAnimationFrame`, `setTimeout`, `performance.now()` and `Math.random()`. The build runs it on a clock and a seed of its own, so it plays the same way every time.
- Words come from `messages.text` or `verbatim`. The act is recorded once for each locale, so it cannot show a value from a query. Draw such a value with a part next to the act.
- The `types` of `tsconfig.json` include `vite-plus/client`, which types the import of a CSS or image file.

## Place it on a page

```ts no-check
import { Act, MainRegion } from "@r_masseater/plover/ui";

MainRegion(html).children(Act(html.section, intro), Page(html.div).children(...));
```

`MainRegion` is `Main` without its margins, so an act in it reaches the edges of the screen. In `Main`, the act is as wide as the page.

A scrolled act plays while its own element passes the screen. `Act(html.div, intro, { during })` plays it during another stretch of the page, from the next section. A `"cover"` act needs one.

In `vp dev` the act runs as written, so a change shows at once. A build plays an act again only when its files, the theme or its messages change, and that takes about a minute. It keeps the result in `src/generated/acts/`. Commit that folder, so the build in CI needs no browser. Never edit it.

## Switch parts with the scroll

`storyline` names the chapters of a page, and `Cue` changes a part while one of them is read. Neither needs JavaScript or CSS of the app.

```ts no-check
import {
  Act,
  ChapterBar,
  ChapterPane,
  Cue,
  Layers,
  ShownWith,
  Sticky,
  storyline,
} from "@r_masseater/plover/ui";

const story = storyline({ chapters: { start: 0.2, relay: 1, goal: 0 }, acts: ["field"] });

story
  .Scope(html.div)
  .children(
    MainRegion(html).children(
      ChapterBar(html.div).children(
        Layers(html.div).children(
          Cue(html.div, { during: story.reading("start"), effect: "shown" }).children(startTitle),
          Cue(html.div, { during: story.reading("relay"), effect: "shown" }).children(relayTitle),
        ),
      ),
      story
        .Chapter(html.section, "relay")
        .children(
          ChapterPane(html.div).children(
            ShownWith(Sticky(html.div, { offset: "none" }), "still").children(relayTitle),
            ShownWith(Act(html.div, field, { line: story.line("field") }), "motion"),
            Act(html.div, shout, { during: story.on("field", { from: 0.4, to: 0.8 }) }),
          ),
        ),
    ),
  );
```

- The number of a chapter is how many screens its pane rests before the next chapter slides over it.
- `story.reading(name)` is the time a chapter is in view, `story.held(name, { from, to })` a part of its rest, and `story.on(line, { from, to })` a part of the act that was placed with `line`. All go to `during` of `Cue` and `Act`.
- The `effect` of `Cue` is `shown`, `hidden`, `lit`, `flash`, `front`, `fade-in`, `fade-out` or `pop-in`. The last three keep their end state.
- For a part that follows its own way through the screen, wrap it in `Watched` and pass `watched({ from, to })`.
- A reader who asks for less motion sees the page without the bar and the cues: a `shown` part is there only with `still: true`, a `fade-out` part is gone, and the others look as they do without a cue. Put what only makes sense with motion in `ShownWith(..., "motion")` and its stand-in in `ShownWith(..., "still")`.
- `Cue`, `Overlay` and `ShownWith` go around the element of another part, as in `Cue(Overlay(Badge(html.span)), ...)`. Two effects of `Cue` need two nested elements.

## Fix what the build refuses

The build names the act, the element and the reason, and ships nothing until the act passes.

| The message says                                | Fix                                                                                                        |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Place or size changes during the act            | Move with `translate` and `scale` in place of `top`, `width` or `margin`                                   |
| A filter, shadow or another property changes    | Fade between two elements with `opacity`                                                                   |
| Skewed or turned in depth                       | Use `translate`, `rotate` and `scale` in the plane                                                         |
| A color is not a color of the theme             | Use a variable of the theme, or add a tone to `src/theme.ts`                                               |
| Follows no rule of the screen size              | Size it by the screen, or by `min()`, `max()` or `clamp()` of lengths, with few breakpoints                |
| At a different time on different screens        | Decide the moment from `progress()` alone, never from a width in pixels                                    |
| Contrast is too low, or text is outside         | Change the color behind the words, or their size and place, at the named screen size                       |
| Flashes more than three times within one second | Slow it down, or make the flashing area smaller than a quarter of the screen                               |
| The inside of a canvas or video cannot be read  | Build the picture from elements                                                                            |
| A control is in the act                         | Put the button or the input on the page, outside the act                                                   |
| Differs from the written act                    | Remove the effect that the named element uses until the difference is gone, such as a blend mode or a mask |

Words that change during the act, `::before` and `::after` whose `content` stays the same from the start, and a `z-index` that changes all work. Each different wording ships as an element of its own.

## Prove it

Test the built page in a real browser at the start, the middle and the end of the act, and with `reducedMotion: "reduce"`. `apps/plover-todo/src/stage/stage.test.ts` of [masseater/plover](github:masseater/plover) does this for a scrolled and a timed act, and `apps/plover-todo/src/story/story.test.ts` for chapters, cues and the other stages.

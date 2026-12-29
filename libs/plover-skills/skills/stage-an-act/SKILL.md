---
name: stage-an-act
description: >
  Use when a page of a plover app needs a look or a motion that the parts of `@r_masseater/plover/ui`
  cannot draw, such as a scroll-driven scene, a hero animation, or letters that fall and bounce, or when
  the build stops with `[plover/acts]`: writing it in free CSS and JavaScript in a `*.act.ts` file,
  placing it with `Act`, and fixing what the build could not turn into CSS of the theme.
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

| Key     | Meaning                                                                                                                                                          |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `clock` | `scrolled({ screens: 3 })` ties the act to a scroll of three screens, and one second of a CSS animation is one screen. `timed("5 seconds")` plays once when seen |
| `still` | The moment, from 0 to 1, that is shown to a reader who asks for less motion, in print and, for a timed act, without JavaScript                                   |
| `view`  | The elements, with `.class()` and any tag                                                                                                                        |
| `play`  | Optional `(root, progress) => void` that moves the elements with JavaScript. `progress()` is the place in the act from 0 to 1                                    |

- The stage is as large as the screen. Give the root element `position: absolute; inset: 0`, and size everything by the screen, as in `40vmin`, `10%` or `max(16px, 4vmin)`.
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

In `vp dev` the act runs as written, so a change shows at once. A build plays an act again only when its files, the theme or its messages change, and that takes about a minute. It keeps the result in `src/generated/acts/`. Commit that folder, so the build in CI needs no browser. Never edit it.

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

Words that change during the act, `::before` and `::after`, and a `z-index` that changes all work. Each different wording ships as an element of its own.

## Prove it

Test the built page in a real browser at the start, the middle and the end of the act, and with `reducedMotion: "reduce"`. `apps/plover-todo/src/stage/stage.test.ts` of [masseater/plover](github:masseater/plover) does this for a scrolled and a timed act.

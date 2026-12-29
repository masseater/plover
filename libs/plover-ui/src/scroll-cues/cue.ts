import type { RegisteredTone } from "@r_masseater/plover-model/app-definition";
import type { Html } from "effect/ui/html";

import { flagged, trait } from "#/mark-element/index.ts";
import type { Attributed, HtmlElement } from "#/mark-element/index.ts";

import { duringStyle, spanOver } from "./during.ts";
import type { During, Stretch } from "./during.ts";

/**
 * @hime5 plover.design-system.scroll-cues.cue-effect
 * @stability experimental
 */
export type CueEffect =
  | "shown"
  | "hidden"
  | "lit"
  | "flash"
  | "front"
  | "fade-in"
  | "fade-out"
  | "pop-in";

/** @hime5 plover.design-system.scroll-cues.watched-line */
const WATCHED_LINE = "--watched";

/** @stability experimental */
export const Cue = <Msg, Tag extends Html.ContainerTag>(
  element: HtmlElement<Msg, Tag>,
  {
    during,
    effect,
    still,
    tone,
  }: Readonly<{
    during: During | readonly [During, During];
    effect: CueEffect;
    still?: boolean;
    tone?: RegisteredTone;
  }>,
): HtmlElement<Msg, Tag> =>
  trait(element, {
    "data-cue": effect,
    "data-cue-still": flagged(still),
    "data-tone": tone,
  }).style(duringStyle([during].flat()));

/** @stability experimental */
export const Watched = <Out>(element: Attributed<Out>): Out =>
  trait(element, { "data-watched": "" });

/** @stability experimental */
export const watched = (stretch: Stretch): During => ({
  line: WATCHED_LINE,
  span: spanOver("cover", stretch),
});

/** @stability experimental */
export const ShownWith = <Out>(element: Attributed<Out>, motion: "motion" | "still"): Out =>
  trait(element, { "data-shown-with": motion });

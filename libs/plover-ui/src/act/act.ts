import { Array as Arr, Option, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { flagged, styled } from "#/mark-element/index.ts";
import type { HtmlElement } from "#/mark-element/index.ts";
import { duringStyle } from "#/scroll-cues/index.ts";
import type { During } from "#/scroll-cues/index.ts";

import { CLOCK_KIND } from "./act-clock.ts";
import type { ActClock } from "./act-clock.ts";
import { PLAY_WHEN_SEEN, liveMount } from "./act-live.ts";
import type { Play } from "./act-live.ts";
import { scoreOf } from "./act-score.ts";
import type { BakedAct } from "./act-score.ts";
import { shapeOf, stageStyle } from "./act-stage.ts";
import type { ActStage } from "./act-stage.ts";
import { ACT_TAGS } from "./act-tags.ts";

/**
 * @hime5 plover.design-system.act.act-spec
 * @stability experimental
 */
export interface ActSpec {
  readonly clock: ActClock;
  readonly stage?: ActStage;
  readonly still: number;
  readonly view: (html: Html.Tags<never>) => View.Content<never>;
  readonly play?: Play;
}

/**
 * @hime5 plover.design-system.act.live-act
 * @stability experimental
 */
export interface LiveAct extends ActSpec {
  readonly kind: "live";
  readonly mount: ReturnType<typeof liveMount>;
}

/**
 * @stability experimental
 * @hime5 plover.plover-ui.src.design-system.act.act-source
 */
export type ActSource = LiveAct | BakedAct;

/** @stability experimental */
export const act = (spec: ActSpec): ActSource => ({
  ...spec,
  kind: "live",
  mount: liveMount({
    clock: spec.clock,
    still: spec.still,
    play: Option.fromUndefinedOr(spec.play),
  }),
});

const contentOf = (source: ActSource): readonly View.Input<never>[] => {
  if (source.kind === "baked") {
    return scoreOf(source);
  }
  return pipe(ACT_TAGS, Arr.map(source.view));
};

const stageOf = (source: ActSource): readonly View.Content<never>[] =>
  pipe(
    ACT_TAGS,
    Arr.map((tags) =>
      styled(tags.div, "act-stage", { "data-act-stage": source.kind }).children(
        ...contentOf(source),
      ),
    ),
  );

/** @hime5 plover.design-system.act.act-tag */
type ActTag = "section" | "div" | "span";

/** @hime5 plover.design-system.act.own-line */
const OWN_LINE: Readonly<Record<string, string>> = { "--act-name": "--act" };

const lineStyle = (line: string | undefined): Readonly<Record<string, string>> =>
  Option.match(Option.fromUndefinedOr(line), {
    onNone: () => OWN_LINE,
    onSome: (name) => ({ "--act-name": `--act, ${name}` }),
  });

const followed = (during: During | undefined): Readonly<Record<string, string>> =>
  Option.match(Option.fromUndefinedOr(during), {
    onNone: () => ({}),
    onSome: (found) => duringStyle([found]),
  });

/** @stability experimental */
export const Act = <Msg, Tag extends ActTag>(
  element: HtmlElement<Msg, Tag>,
  source: ActSource,
  options: Readonly<{ during?: During; line?: string }> = {},
): HtmlElement<Msg, Tag> => {
  const { clock, still, stage = "screen" } = source;
  const isFollowing = pipe(Option.fromUndefinedOr(options.during), Option.isSome);
  const framed = styled(element, "act", {
    "data-act": clock.kind,
    "data-act-source": source.kind,
    "data-act-shape": shapeOf(stage),
    "data-act-during": flagged(isFollowing),
  })
    .style({
      "--act-seconds": String(clock.seconds),
      "--act-still": String(still),
      ...stageStyle(stage),
      ...lineStyle(options.line),
      ...followed(options.during),
    })
    .children(...stageOf(source));
  if (source.kind === "live") {
    return framed.onMount(source.mount);
  }
  if (clock.kind === CLOCK_KIND.timed) {
    return framed.onMount(PLAY_WHEN_SEEN);
  }
  return framed;
};

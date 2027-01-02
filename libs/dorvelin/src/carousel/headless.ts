import { Array as Arr, Boolean as Bool, Option, Predicate, Schema, pipe } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { DirectionProvider } from "effect/ui/kit";

import { isRightToLeft } from "#/active-list/index.ts";
import { flags, spoken, when } from "#/flag.ts";
import {
  BOTH_SIDES,
  FULL_SHARE,
  NEIGHBORS,
  NO_AMOUNT,
  ORIGIN,
  PERCENT_SCALE,
  PLACE_STEP,
  SINGLE_UNIT,
} from "#/numbers.ts";
import type { Neighbor } from "#/numbers.ts";
import { ownStyle } from "#/own-style.ts";

import { TrackSlides, TurnByItself } from "./mounts.ts";
import { Pushed, isShown, lastIndex, reachedIndex, slidePlace, thrownBy } from "./places.ts";
import type { Track } from "./places.ts";

/**
 * @hime5 dorvelin.carousel.slide
 * @stability experimental
 */
export const CarouselSlide = Schema.Struct({ value: Schema.String, label: Schema.String });

/**
 * @hime5 dorvelin.carousel.props
 * @stability experimental
 */
export const CarouselProps = Schema.Struct({
  slides: Schema.Array(CarouselSlide),
  index: Schema.Finite,
  label: Schema.optional(Schema.String),
  shown: Schema.optional(Schema.Finite),
  loop: Schema.optional(Schema.Boolean),
  every: Schema.optional(Schema.Finite),
  playing: Schema.optional(Schema.Boolean),
  draggable: Schema.optional(Schema.Boolean),
});

/** @internal */
export type Props = typeof CarouselProps.Type;

/**
 * @hime5 dorvelin.carousel.events
 * @stability experimental
 */
export const CarouselEvents = UiSchema.TaggedEnum({
  Requested: { index: Schema.Finite },
  RequestedPlay: { playing: Schema.Boolean },
});

/** @stability experimental */
export const carouselEvents = (): typeof CarouselEvents => CarouselEvents;

/** @hime5 dorvelin.carousel.message */
const CarouselMessage = UiSchema.TaggedEnum({
  Went: { index: Schema.Finite },
  Pushed: { push: Pushed },
  Turned: {},
  PressedPlay: {},
});

/** @internal */
export const trackOf = ({ slides, shown = SINGLE_UNIT, loop = false }: Props): Track => ({
  count: Arr.length(slides),
  shown,
  loop,
});

const isPlaying = ({ every, playing = true }: Props): boolean =>
  Predicate.isNotUndefined(every) && playing;

const wentTo = (props: Props, index: number): readonly (typeof CarouselEvents.Type)[] => {
  const reached = reachedIndex(trackOf(props), index);
  if (reached === props.index) {
    return [];
  }
  return [CarouselEvents.Requested({ index: reached })];
};

/** @internal */
export const slideAt = ({ slides }: Props, value: string): number =>
  pipe(
    slides,
    Arr.findFirstIndex((slide) => slide.value === value),
    Option.getOrElse(() => NO_AMOUNT),
  );

const slideState = (
  props: Props,
  value: string,
  { drag, side }: Readonly<{ drag: number; side: number }>,
): { readonly shown: boolean; readonly label: string; readonly transform: string } => {
  const track = trackOf(props);
  const at = slideAt(props, value);
  const place = slidePlace(track, props.index, at);
  const moved = (place + drag) * side * PERCENT_SCALE;
  return {
    shown: isShown(track, place),
    label: pipe(
      Arr.get(props.slides, at),
      Option.match({
        onNone: () => value,
        onSome: ({ label }) => `${label} (${at + PLACE_STEP} / ${track.count})`,
      }),
    ),
    transform: `translateX(${moved}%)`,
  };
};

const shownMarks = (
  shown: boolean,
): Readonly<{
  "aria-hidden": "true" | undefined;
  inert: "" | undefined;
  "data-shown": "" | undefined;
}> => ({
  ...spoken({ "aria-hidden": !shown }),
  ...flags({ inert: !shown, "data-shown": shown }),
});

const announcedWhile = (playing: boolean): "off" | "polite" =>
  Bool.match(playing, { onFalse: () => "polite" as const, onTrue: () => "off" as const });

type Mounted<Told> = Mount.Issued<typeof CarouselMessage.Type, never, HTMLElement, Told>;

const turning = (props: Props): Mounted<"turn"> =>
  pipe(
    TurnByItself({ every: props.every, playing: isPlaying(props), index: props.index }),
    Mount.map(() => CarouselMessage.Turned()),
  );

const pushing = (props: Props): Mounted<typeof Pushed.Type> =>
  pipe(
    TrackSlides({ shown: trackOf(props).shown, disabled: props.draggable === false }),
    Mount.map((push) => CarouselMessage.Pushed({ push })),
  );

/**
 * @internal
 */
export const HeadlessCarousel = Html.component({
  name: "Carousel",
  props: CarouselProps,
  model: Schema.Struct({ drag: Schema.Finite }),
  message: CarouselMessage,
  events: CarouselEvents,
  reads: { direction: { provider: DirectionProvider, optional: true } },
  restore: false,
}).make({
  init: () => ({ drag: NO_AMOUNT }),
  update: {
    Went: (step, { index }) => step.emit(...wentTo(step.props, index)),
    Pushed: (step, { push }) => {
      if (!push.settled) {
        return step.evolve({ drag: push.slides });
      }
      const index = step.props.index + thrownBy(push, trackOf(step.props));
      return step.evolve({ drag: NO_AMOUNT }).emit(...wentTo(step.props, index));
    },
    Turned: (step) => {
      const { props } = step;
      const next = (props.index + PLACE_STEP) % (lastIndex(trackOf(props)) + PLACE_STEP);
      return step.emit(...wentTo(props, next));
    },
    PressedPlay: (step) =>
      step.emit(CarouselEvents.RequestedPlay({ playing: !isPlaying(step.props) })),
  },
  parts: (part, { drag }) => {
    const { props } = part;
    const { slides, index, label, shown: count = SINGLE_UNIT } = props;
    const playing = isPlaying(props);
    const side = FULL_SHARE - BOTH_SIDES * Number(isRightToLeft(part.reads.direction));
    return {
      slides,
      playing,
      root: part.part("div", (element) =>
        element
          .attrs({ role: "region", "aria-roledescription": "carousel", "aria-label": label })
          .onMount(turning(props)),
      ),
      viewport: part.part("div", (element) =>
        element
          .attrs({
            ...flags({ "data-dragging": drag !== ORIGIN }),
            "aria-live": announcedWhile(playing),
          })
          .forward(ownStyle({ display: "grid", overflow: "hidden" }))
          .onMount(pushing(props)),
      ),
      slide: part.part("div", (element, value: string) => {
        const { shown, label: name, transform } = slideState(props, value, { drag, side });
        return element
          .attrs({ role: "group", "aria-roledescription": "slide", "aria-label": name })
          .attrs(shownMarks(shown))
          .forward(ownStyle({ gridArea: "1 / 1", width: `${PERCENT_SCALE / count}%`, transform }));
      }),
      turn: part.part("button", (element, way: Neighbor) =>
        element
          .attr("type", "button")
          .disabled(Arr.isReadonlyArrayEmpty(wentTo(props, index + NEIGHBORS[way])))
          .on("click", CarouselMessage.Went({ index: index + NEIGHBORS[way] })),
      ),
      dot: part.part("button", (element, value: string) => {
        const at = slideAt(props, value);
        return element
          .attrs({ type: "button", ...when(at === index, { "aria-current": "true" }) })
          .on("click", CarouselMessage.Went({ index: at }));
      }),
      play: part.part("button", (element) =>
        element
          .attrs({ type: "button", ...flags({ "data-playing": playing }) })
          .on("click", CarouselMessage.PressedPlay()),
      ),
    };
  },
});

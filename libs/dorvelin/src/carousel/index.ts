import { Array as Arr, Option, Predicate, Result, Schema, pipe } from "effect";

import { choiceIn } from "#/describe-choices/index.ts";
import { describePart, sets, takes } from "#/describe-part/index.ts";

import { CarouselEvents, HeadlessCarousel, slideAt, trackOf } from "./headless.ts";
import type { Props } from "./headless.ts";
import { reachedIndex } from "./places.ts";

export { CarouselEvents, CarouselProps, CarouselSlide } from "./headless.ts";

/** @stability experimental */
export const Carousel = describePart(HeadlessCarousel, {
  kind: "carousel",
  anchors: ["root"],
  face: (props) => ({
    value: pipe(
      Arr.get(props.slides, props.index),
      Option.map(({ value }) => value),
      Option.getOrNull,
    ),
    options: props.slides,
  }),
  actions: {
    set: sets("Show one slide.", Schema.String, (props: Props, value) =>
      choiceIn(props.slides, value, () => {
        const index = reachedIndex(trackOf(props), slideAt(props, value));
        return CarouselEvents.Requested({ index });
      }),
    ),
    play: takes("Turn by itself, or stay.", Schema.Boolean, (props: Props, playing) => {
      if (Predicate.isUndefined(props.every)) {
        return Result.fail("this carousel does not turn by itself");
      }
      return Result.succeed(CarouselEvents.RequestedPlay({ playing }));
    }),
  },
});

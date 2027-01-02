import {
  Effect,
  Function,
  Array as Arr,
  Boolean as Bool,
  Number as Num,
  Option,
  Result,
  Schema,
  pipe,
} from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { behavior } from "#/behaviors/index.ts";
import { FormFields, locksOf, isLocked } from "#/describe-choices/index.ts";
import { describePart, sets } from "#/describe-part/index.ts";
import { flags, spoken } from "#/flag.ts";
import { snapped } from "#/motion/index.ts";
import {
  COUNT_START,
  FULL_SHARE,
  LOWEST_ALLOWED,
  NO_AMOUNT,
  ORIGIN,
  PERCENT_SCALE,
  PLACE_STEP,
  SINGLE_UNIT,
} from "#/numbers.ts";
import { ownStyle } from "#/own-style.ts";

/**
 * @hime5 dorvelin.rating.props
 * @stability experimental
 */
export const RatingProps = Schema.Struct({
  value: Schema.NullOr(Schema.Finite),
  max: Schema.optional(Schema.Finite),
  step: Schema.optional(Schema.Finite),
  label: Schema.optional(Schema.String),
  clearable: Schema.optional(Schema.Boolean),
  ...FormFields,
});

type Props = typeof RatingProps.Type;

/**
 * @hime5 dorvelin.rating.events
 * @stability experimental
 */
export const RatingEvents = UiSchema.TaggedEnum({
  Picked: { value: Schema.NullOr(Schema.Finite) },
});

/** @stability experimental */
export const ratingEvents = (): typeof RatingEvents => RatingEvents;

/** @hime5 dorvelin.rating.message */
const RatingMessage = UiSchema.TaggedEnum({
  Hovered: { place: Schema.Finite },
  Left: {},
  Pressed: { place: Schema.Finite },
  Keyed: { value: Schema.Finite },
});

type Message = typeof RatingMessage.Type;

/** @hime5 dorvelin.rating.stars */
const STARS = 5;

const mostOf = ({ max = STARS }: Props): number => max;

const stepOf = ({ step = SINGLE_UNIT }: Props): number => step;

const coveredBy = (star: Element, clientX: number, rtl: boolean): number => {
  const { left, right, width } = star.getBoundingClientRect();
  const covered = Bool.match(rtl, {
    onFalse: () => clientX - left,
    onTrue: () => right - clientX,
  });
  return pipe(covered / width, Num.clamp({ minimum: LOWEST_ALLOWED, maximum: FULL_SHARE }));
};

const TrackStars = behavior<Message>()("DorvelinTrackStars", {}, ({ node, signal, tell }) =>
  Effect.sync(() => {
    const placeOf = ({ clientX }: PointerEvent): number => {
      const rtl = getComputedStyle(node).direction === "rtl";
      return pipe(
        Arr.fromIterable(node.querySelectorAll("[data-star]")),
        Arr.map((star) => coveredBy(star, clientX, rtl)),
        Num.sumAll,
      );
    };
    const listening = { signal };
    node.addEventListener(
      "pointermove",
      (event) => {
        tell(RatingMessage.Hovered({ place: placeOf(event) }));
      },
      listening,
    );
    node.addEventListener(
      "pointerleave",
      () => {
        tell(RatingMessage.Left());
      },
      listening,
    );
    node.addEventListener(
      "click",
      (event) => {
        tell(RatingMessage.Pressed({ place: placeOf(event) }));
      },
      listening,
    );
  }),
);

const raised = (props: Props, place: number): number => {
  const step = stepOf(props);
  const reached = pipe(
    Math.ceil(place / step) * step,
    Num.clamp({ minimum: step, maximum: mostOf(props) }),
  );
  return snapped(reached, step);
};

const ratedBy = (props: Props, key: string): Option.Option<number> => {
  const value = props.value ?? NO_AMOUNT;
  const maximum = mostOf(props);
  const steps: Readonly<Record<string, number>> = {
    ArrowRight: value + stepOf(props),
    ArrowUp: value + stepOf(props),
    ArrowLeft: value - stepOf(props),
    ArrowDown: value - stepOf(props),
    Home: NO_AMOUNT,
    End: mostOf(props),
  };
  return pipe(
    Option.fromUndefinedOr(steps[key]),
    Option.map(Num.clamp({ minimum: LOWEST_ALLOWED, maximum })),
    Option.map((next) => snapped(next, stepOf(props))),
  );
};

const picked = (props: Props, value: number): typeof RatingEvents.Type => {
  const isEmpty = value === ORIGIN || (props.clearable === true && value === props.value);
  return RatingEvents.Picked({
    value: pipe(
      Option.some(value),
      Option.filter(() => !isEmpty),
      Option.getOrNull,
    ),
  });
};

const slid = (
  props: Props,
): Readonly<
  Record<"aria-valuemin" | "aria-valuemax" | "aria-valuenow" | "aria-valuetext", string> &
    Record<"aria-required" | "aria-readonly" | "aria-disabled", "true" | undefined>
> => ({
  "aria-valuemin": "0",
  "aria-valuemax": String(mostOf(props)),
  "aria-valuenow": String(props.value ?? NO_AMOUNT),
  "aria-valuetext": `${props.value ?? NO_AMOUNT} / ${mostOf(props)}`,
  ...spoken({
    "aria-required": props.required,
    "aria-readonly": props.readOnly,
    "aria-disabled": props.disabled,
  }),
});

/** @hime5 dorvelin.rating.model */
const RatingModel = Schema.Struct({ hover: Schema.NullOr(Schema.Finite) });

const marksOf = (
  { disabled }: Props,
  { hover }: typeof RatingModel.Type,
): ReturnType<typeof flags> =>
  flags({ "data-disabled": disabled, "data-hovering": hover !== Function.constNull() });

const fillOf = (shown: number, place: number): number =>
  pipe(shown - place + PLACE_STEP, Num.clamp({ minimum: LOWEST_ALLOWED, maximum: FULL_SHARE }));

const Headless = Html.component({
  name: "Rating",
  props: RatingProps,
  model: RatingModel,
  message: RatingMessage,
  events: RatingEvents,
  restore: false,
}).make({
  init: () => ({ hover: Function.constNull() }),
  update: {
    Hovered: (step, { place }) => {
      if (isLocked(step.props)) {
        return step.model;
      }
      return step.evolve({ hover: raised(step.props, place) });
    },
    Left: (step) => step.evolve({ hover: Function.constNull() }),
    Pressed: (step, { place }) => {
      if (isLocked(step.props)) {
        return step.model;
      }
      return step.emit(picked(step.props, raised(step.props, place)));
    },
    Keyed: (step, { value }) => step.emit(picked({ ...step.props, clearable: false }, value)),
  },
  parts: (part, model) => {
    const { props } = part;
    const shown = model.hover ?? props.value ?? NO_AMOUNT;
    return {
      shown,
      stars: Arr.range(COUNT_START, mostOf(props)),
      root: part.part("div", (element) =>
        element
          .attrs({ role: "slider", tabindex: "0", "aria-label": props.label })
          .attrs(slid(props))
          .attrs(marksOf(props, model))
          .on(
            "keydown",
            ({ key }) =>
              pipe(
                ratedBy(props, key),
                Option.filter(() => !isLocked(props)),
                Option.map((value) => RatingMessage.Keyed({ value })),
                Option.getOrUndefined,
              ),
            { preventDefault: true },
          )
          .onMount(TrackStars({})),
      ),
      star: part.part("span", (element, place: number) => {
        const fill = fillOf(shown, place);
        return element
          .attrs({
            "aria-hidden": "true",
            "data-star": String(place),
            ...flags({
              "data-filled": fill === FULL_SHARE,
              "data-partial": fill > ORIGIN && fill < FULL_SHARE,
            }),
          })
          .forward(ownStyle({ "--rating-fill": `${fill * PERCENT_SCALE}%` }));
      }),
      field: part.part("input", (element) =>
        element.attrs({
          type: "hidden",
          name: props.name,
          form: props.form,
          value: String(props.value ?? ""),
        }),
      ),
    };
  },
});

/** @stability experimental */
export const Rating = describePart(Headless, {
  kind: "rating",
  anchors: ["root"],
  face: (props) => ({
    ...locksOf(props),
    value: props.value,
    min: 0,
    max: mostOf(props),
    step: stepOf(props),
  }),
  actions: {
    set: sets("Rate it, or null to clear.", Schema.NullOr(Schema.Finite), (props: Props, value) => {
      const wanted = value ?? NO_AMOUNT;
      const isRated = pipe(
        wanted,
        Num.between({ minimum: LOWEST_ALLOWED, maximum: mostOf(props) }),
      );
      if (!isRated || snapped(wanted, stepOf(props)) !== wanted) {
        return Result.fail(`rate from 0 to ${mostOf(props)} in steps of ${stepOf(props)}`);
      }
      return Result.succeed(picked({ ...props, clearable: false }, wanted));
    }),
  },
});

import { Array as Arr, Boolean as Bool, Number as Num, Option, Result, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { behavior } from "#/behaviors/index.ts";
import { locksOf } from "#/describe-choices/index.ts";
import { describePart, sets } from "#/describe-part/index.ts";
import { flag, said, stateless } from "#/flag.ts";
import { snapped } from "#/motion/index.ts";
import { HUNDRED, ONE, ZERO } from "#/numbers.ts";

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
  disabled: Schema.optional(Schema.Boolean),
  readOnly: Schema.optional(Schema.Boolean),
  required: Schema.optional(Schema.Boolean),
  name: Schema.optional(Schema.String),
  form: Schema.optional(Schema.String),
});

type Props = typeof RatingProps.Type;

/**
 * @hime5 dorvelin.rating.events
 * @stability experimental
 */
export const RatingEvents = UiSchema.TaggedEnum({
  Picked: { value: Schema.NullOr(Schema.Finite) },
});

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

const stepOf = ({ step = ONE }: Props): number => step;

const isLocked = ({ disabled = false, readOnly = false }: Props): boolean => disabled || readOnly;

const coveredBy = (star: Element, clientX: number, rtl: boolean): number => {
  const { left, right, width } = star.getBoundingClientRect();
  const covered = Bool.match(rtl, {
    onFalse: () => clientX - left,
    onTrue: () => right - clientX,
  });
  return pipe(covered / width, Num.clamp({ minimum: ZERO, maximum: ONE }));
};

/** @hime5 dorvelin.rating.track-stars */
const TrackStars = behavior<Message>()("DorvelinTrackStars", {}, ({ node, signal, tell }) => {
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
});

const raised = (props: Props, place: number): number => {
  const step = stepOf(props);
  const reached = pipe(
    Math.ceil(place / step) * step,
    Num.clamp({ minimum: step, maximum: mostOf(props) }),
  );
  return snapped(reached, step);
};

const ratedBy = (props: Props, key: string): Option.Option<number> => {
  const value = props.value ?? ZERO;
  const maximum = mostOf(props);
  const steps: Readonly<Record<string, number>> = {
    ArrowRight: value + stepOf(props),
    ArrowUp: value + stepOf(props),
    ArrowLeft: value - stepOf(props),
    ArrowDown: value - stepOf(props),
    Home: ZERO,
    End: mostOf(props),
  };
  return pipe(
    Option.fromUndefinedOr(steps[key]),
    Option.map(Num.clamp({ minimum: ZERO, maximum })),
    Option.map((next) => snapped(next, stepOf(props))),
  );
};

const picked = (props: Props, value: number): typeof RatingEvents.Type => {
  const isEmpty = value === ZERO || (props.clearable === true && value === props.value);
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
  "aria-valuenow": String(props.value ?? ZERO),
  "aria-valuetext": `${props.value ?? ZERO} / ${mostOf(props)}`,
  "aria-required": said(props.required),
  "aria-readonly": said(props.readOnly),
  "aria-disabled": said(props.disabled),
});

/** @hime5 dorvelin.rating.headless */
const Headless = Html.component({
  name: "Rating",
  props: RatingProps,
  model: Schema.Struct({ hover: Schema.NullOr(Schema.Finite) }),
  message: RatingMessage,
  events: RatingEvents,
  restore: false,
}).make({
  init: () => ({ hover: stateless() }),
  update: {
    Hovered: (step, { place }) => {
      if (isLocked(step.props)) {
        return step.model;
      }
      return step.evolve({ hover: raised(step.props, place) });
    },
    Left: (step) => step.evolve({ hover: stateless() }),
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
    const shown = model.hover ?? props.value ?? ZERO;
    return {
      shown,
      stars: Arr.range(ONE, mostOf(props)),
      root: part.part("div", (element) =>
        element
          .attrs({ role: "slider", tabindex: "0", "aria-label": props.label })
          .attrs(slid(props))
          .attrs({
            "data-disabled": flag(props.disabled),
            "data-hovering": flag(model.hover !== stateless()),
          })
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
        const fill = pipe(shown - place + ONE, Num.clamp({ minimum: ZERO, maximum: ONE }));
        return element
          .attrs({
            "aria-hidden": "true",
            "data-star": String(place),
            "data-filled": flag(fill === ONE),
            "data-partial": flag(fill > ZERO && fill < ONE),
          })
          .style({ "--rating-fill": `${fill * HUNDRED}%` });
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
      const wanted = value ?? ZERO;
      const isRated = pipe(wanted, Num.between({ minimum: ZERO, maximum: mostOf(props) }));
      if (!isRated || snapped(wanted, stepOf(props)) !== wanted) {
        return Result.fail(`rate from 0 to ${mostOf(props)} in steps of ${stepOf(props)}`);
      }
      return Result.succeed(picked({ ...props, clearable: false }, wanted));
    }),
  },
});

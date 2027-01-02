import { Function, Array as Arr, Option, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ListNavigation } from "effect/ui/kit";

import { choiceIn } from "#/describe-choices/index.ts";
import { describePart, sets } from "#/describe-part/index.ts";
import { flags, sends, when } from "#/flag.ts";
import { NEIGHBORS, NO_AMOUNT } from "#/numbers.ts";
import type { Neighbor } from "#/numbers.ts";

/**
 * @hime5 dorvelin.stepper.step
 * @stability experimental
 */
export const StepperStep = Schema.Struct({
  value: Schema.String,
  label: Schema.String,
  done: Schema.optional(Schema.Boolean),
  optional: Schema.optional(Schema.Boolean),
  invalid: Schema.optional(Schema.Boolean),
  disabled: Schema.optional(Schema.Boolean),
});

/**
 * @hime5 dorvelin.stepper.props
 * @stability experimental
 */
export const StepperProps = Schema.Struct({
  steps: Schema.Array(StepperStep),
  value: Schema.String,
  linear: Schema.optional(Schema.Boolean),
  orientation: Schema.optional(ListNavigation.Orientation),
  label: Schema.optional(Schema.String),
});

type Props = typeof StepperProps.Type;

/**
 * @hime5 dorvelin.stepper.events
 * @stability experimental
 */
export const StepperEvents = UiSchema.TaggedEnum({ Requested: { value: Schema.String } });

/** @stability experimental */
export const stepperEvents = (): typeof StepperEvents => StepperEvents;

/**
 * @hime5 dorvelin.stepper.status
 * @stability experimental
 */
export type StepStatus = "current" | "done" | "invalid" | "ahead";

/**
 * @hime5 dorvelin.stepper.placed
 * @stability experimental
 */
export interface PlacedStep {
  readonly value: string;
  readonly label: string;
  readonly index: number;
  readonly status: StepStatus;
  readonly reachable: boolean;
}

const statusOf = (
  { value, done = false, invalid = false }: typeof StepperStep.Type,
  current: string,
): StepStatus => {
  if (value === current) {
    return "current";
  }
  if (invalid) {
    return "invalid";
  }
  if (done) {
    return "done";
  }
  return "ahead";
};

/** @stability experimental */
export const placedSteps = ({
  steps,
  value,
  linear = false,
}: typeof StepperProps.Type): readonly PlacedStep[] => {
  const waiting = pipe(
    steps,
    Arr.findFirstIndex((step) => step.done !== true && step.optional !== true),
    Option.getOrElse(() => Arr.length(steps)),
  );
  return pipe(
    steps,
    Arr.map((step, index) => ({
      value: step.value,
      label: step.label,
      index,
      status: statusOf(step, value),
      reachable: step.value === value || (step.disabled !== true && (!linear || index <= waiting)),
    })),
  );
};

const neighbour = (props: Props, by: number): Option.Option<string> => {
  const placed = placedSteps(props);
  const at = pipe(
    placed,
    Arr.findFirstIndex(({ value }) => value === props.value),
    Option.getOrElse(() => NO_AMOUNT),
  );
  return pipe(
    Arr.get(placed, at + by),
    Option.filter(({ reachable }) => reachable),
    Option.map(({ value }) => value),
  );
};

const choices = (
  props: Props,
): readonly Readonly<{ value: string; label: string; disabled: boolean }>[] =>
  pipe(
    placedSteps(props),
    Arr.map(({ value, label, reachable }) => ({ value, label, disabled: !reachable })),
  );

const held = (steps: readonly PlacedStep[], value: string): Option.Option<PlacedStep> =>
  pipe(
    steps,
    Arr.findFirst((step) => step.value === value),
  );

const statusFor = (steps: readonly PlacedStep[], value: string): Option.Option<StepStatus> =>
  pipe(
    held(steps, value),
    Option.map(({ status }) => status),
  );

const isReachable = (steps: readonly PlacedStep[], value: string): boolean =>
  pipe(
    held(steps, value),
    Option.exists(({ reachable }) => reachable),
  );

const requested = (target: Option.Option<string>): Option.Option<typeof StepperEvents.Type> =>
  pipe(
    target,
    Option.map((value) => StepperEvents.Requested({ value })),
  );

const Headless = Html.component({
  name: "Stepper",
  props: StepperProps,
  model: Schema.Null,
  message: StepperEvents,
  events: StepperEvents,
  restore: false,
}).make({
  init: Function.constNull,
  update: { Requested: (step, { value }) => step.emit(StepperEvents.Requested({ value })) },
  parts: (part) => {
    const { props } = part;
    const steps = placedSteps(props);
    const { label, orientation = "horizontal" } = props;
    return {
      steps,
      root: part.part("ol", (element) =>
        element.attrs({ "aria-label": label, "data-orientation": orientation }),
      ),
      step: part.part("li", (element, value: string) =>
        element.attr("data-status", Option.getOrUndefined(statusFor(steps, value))),
      ),
      trigger: part.part("button", (element, value: string) =>
        element
          .attrs({
            type: "button",
            id: part.id("trigger", value),
            ...when(value === props.value, { "aria-current": "step" }),
            "data-status": Option.getOrUndefined(statusFor(steps, value)),
          })
          .disabled(!isReachable(steps, value))
          .on("click", sends(value !== props.value, StepperEvents.Requested({ value }))),
      ),
      panel: part.part("div", (element, value: string) =>
        element.attrs({
          role: "group",
          "aria-labelledby": part.id("trigger", value),
          ...flags({ hidden: value !== props.value }),
        }),
      ),
      move: part.part("button", (element, way: Neighbor) =>
        element
          .attr("type", "button")
          .disabled(Option.isNone(neighbour(props, NEIGHBORS[way])))
          .on("click", () =>
            pipe(neighbour(props, NEIGHBORS[way]), requested, Option.getOrUndefined),
          ),
      ),
    };
  },
});

/** @stability experimental */
export const Stepper = describePart(Headless, {
  kind: "stepper",
  anchors: ["root"],
  items: ["trigger"],
  face: (props) => ({ value: props.value, options: choices(props) }),
  actions: {
    set: sets("Go to a step that can be reached.", Schema.String, (props: Props, value) =>
      choiceIn(choices(props), value, (step) => StepperEvents.Requested({ value: step })),
    ),
  },
  doors: (props) =>
    pipe(
      placedSteps(props),
      Arr.filter(({ reachable, value }) => reachable && value !== props.value),
      Arr.map(({ value, label }) => ({
        label,
        open: { action: "set", value },
        close: { action: "set", value: props.value },
      })),
    ),
});

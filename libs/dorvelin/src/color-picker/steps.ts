import { Function, Option, Predicate, pipe } from "effect";
import type { Component } from "effect/ui";

import { isSettled } from "#/behaviors/index.ts";
import type { AreaPoint } from "#/behaviors/index.ts";
import type { Hsv } from "#/color/index.ts";
import { isLocked } from "#/describe-choices/index.ts";
import { FULL_SHARE } from "#/numbers.ts";

import { ColorPickerEvents, rewritten, shownColor, slid, written } from "./state.ts";
import type { AnyChannel, Model, PickerMessage, Props } from "./state.ts";

type Step = Component.Update<
  Model,
  typeof PickerMessage.Type,
  typeof ColorPickerEvents.Type,
  Props
>;

const changing = (step: Step, color: Hsv, settled: boolean): ReturnType<Step["emit"]> =>
  step
    .evolve({ held: color, typed: Function.constNull() })
    .emit(ColorPickerEvents.Changed({ value: written(step.props, color), settled }));

/** @internal */
export const pulled = (
  step: Step,
  { x, y, phase }: typeof AreaPoint.Type,
): ReturnType<Step["emit"]> => {
  const { held, before } = step.model;
  const color = shownColor(step.props, held);
  const kept = before ?? { held: color, value: step.props.value ?? written(step.props, color) };
  if (phase === "cancel") {
    return step
      .evolve({ held: kept.held, typed: Function.constNull(), before: Function.constNull() })
      .emit(ColorPickerEvents.Changed({ value: kept.value, settled: true }));
  }
  const settled = isSettled(phase);
  const next = pipe(
    Option.some(kept),
    Option.filter(() => !settled),
    Option.getOrNull,
  );
  const moved = { ...color, saturation: x, value: FULL_SHARE - y };
  return step
    .evolve({ held: moved, typed: Function.constNull(), before: next })
    .emit(ColorPickerEvents.Changed({ value: written(step.props, moved), settled }));
};

/** @internal */
export const choosing = (step: Step, text: string): ReturnType<Step["emit"]> => {
  const next = step.evolve({ typed: Function.constNull() });
  return pipe(
    rewritten(step.props, text),
    Option.match({
      onNone: () => next,
      onSome: (value) => next.emit(ColorPickerEvents.Changed({ value, settled: true })),
    }),
  );
};

/** @internal */
export const entered = (step: Step): Model | ReturnType<Step["emit"]> => {
  const { typed } = step.model;
  if (Predicate.isNull(typed) || isLocked(step.props)) {
    return step.model;
  }
  return choosing(step, typed);
};

/** @internal */
export const slidTo = (
  step: Step,
  { channel, amount, settled }: Readonly<{ channel: AnyChannel; amount: string; settled: boolean }>,
): ReturnType<Step["emit"]> =>
  changing(step, slid(shownColor(step.props, step.model.held), channel, amount), settled);

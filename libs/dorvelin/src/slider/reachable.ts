import { Array as Arr, Result, pipe } from "effect";
import type { SliderProps } from "effect/ui/kit";

import { inLimits } from "#/describe-choices/index.ts";
import { AFTER_HEAD, LOWEST_ALLOWED, NO_AMOUNT, PERCENT_SCALE, SINGLE_UNIT } from "#/numbers.ts";

type SliderShape = Pick<SliderProps, "value" | "min" | "max" | "step" | "minStepsBetweenValues">;

/** @hime5 dorvelin.slider.slack */
const SLACK = 1e-6;

const isOnGrid =
  ({ min = LOWEST_ALLOWED, step = SINGLE_UNIT }: SliderShape) =>
  (value: number): boolean => {
    const steps = (value - min) / step;
    return Math.abs(steps - Math.round(steps)) <= SLACK;
  };

const isSpread = (
  { step = SINGLE_UNIT, minStepsBetweenValues = NO_AMOUNT }: SliderShape,
  values: readonly number[],
): boolean => {
  const gap = step * Math.max(LOWEST_ALLOWED, Math.ceil(minStepsBetweenValues));
  return pipe(
    Arr.zip(values, Arr.drop(values, AFTER_HEAD)),
    Arr.every(([low, high]) => high - low >= gap - step * SLACK),
  );
};

/** @internal */
export const reachable = (
  props: SliderShape,
  wanted: SliderShape["value"],
): Result.Result<SliderShape["value"], string> => {
  const { min = LOWEST_ALLOWED, max = PERCENT_SCALE, value } = props;
  const count = Arr.length(Arr.ensure(value));
  return pipe(
    inLimits(wanted, { min, max }),
    Result.filterOrFail(
      (given) =>
        Arr.isArray(given) === Arr.isArray(value) && Arr.length(Arr.ensure(given)) === count,
      () => `it takes as many values as it has now, which is ${count}`,
    ),
    Result.filterOrFail(
      (given) => pipe(Arr.ensure(given), Arr.every(isOnGrid(props))),
      () => "it must lie on a step of the slider",
    ),
    Result.filterOrFail(
      (given) => isSpread(props, Arr.ensure(given)),
      () => "the values must go up, as far apart as the slider keeps them",
    ),
  );
};

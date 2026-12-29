import { Array as Arr, Result, pipe } from "effect";
import type { SliderProps } from "effect/ui/kit";

import { inLimits } from "#/describe-choices/index.ts";
import { HUNDRED, ONE, ZERO } from "#/numbers.ts";

type SliderShape = Pick<SliderProps, "value" | "min" | "max" | "step" | "minStepsBetweenValues">;

/** @hime5 dorvelin.slider.slack */
const SLACK = 1e-6;

const isOnGrid =
  ({ min = ZERO, step = ONE }: SliderShape) =>
  (value: number): boolean => {
    const steps = (value - min) / step;
    return Math.abs(steps - Math.round(steps)) <= SLACK;
  };

const isSpread = (
  { step = ONE, minStepsBetweenValues = ZERO }: SliderShape,
  values: readonly number[],
): boolean => {
  const gap = step * Math.max(ZERO, Math.ceil(minStepsBetweenValues));
  return pipe(
    Arr.zip(values, Arr.drop(values, ONE)),
    Arr.every(([low, high]) => high - low >= gap - step * SLACK),
  );
};

/** @internal */
export const reachable = (
  props: SliderShape,
  wanted: SliderShape["value"],
): Result.Result<SliderShape["value"], string> => {
  const { min = ZERO, max = HUNDRED, value } = props;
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

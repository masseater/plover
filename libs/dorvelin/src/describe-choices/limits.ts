import { Array as Arr, Number as Num, Option, Predicate, Result, pipe } from "effect";

/**
 * @hime5 dorvelin.describe-choices.limits
 * @internal
 */
export interface Limits {
  readonly min?: number | undefined;
  readonly max?: number | undefined;
}

const limitText = ({ min, max }: Limits): string =>
  pipe(
    [
      pipe(
        Option.fromUndefinedOr(min),
        Option.map((least) => `at least ${least}`),
      ),
      pipe(
        Option.fromUndefinedOr(max),
        Option.map((most) => `at most ${most}`),
      ),
    ],
    Arr.getSomes,
    Arr.join(" and "),
  );

const isWithin =
  ({ min, max }: Limits) =>
  (amount: number): boolean =>
    pipe(amount, Num.between({ minimum: min ?? amount, maximum: max ?? amount }));

/** @internal */
export const inLimits = <Value extends number | readonly number[] | null>(
  value: Value,
  limits: Limits,
): Result.Result<Value, string> => {
  const amounts = pipe(Arr.ensure<number | null>(value), Arr.filter(Predicate.isNotNull));
  if (pipe(amounts, Arr.every(isWithin(limits)))) {
    return Result.succeed(value);
  }
  return Result.fail(`it must be ${limitText(limits)}`);
};

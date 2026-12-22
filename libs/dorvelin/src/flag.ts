import { Boolean as Bool, Option, pipe } from "effect";
import { View } from "effect/ui";

/** @internal */
export const stateless = (): null => pipe(Option.none<null>(), Option.getOrNull);

/** @internal */
export const flag = (shown: boolean | undefined): "" | undefined =>
  pipe(
    Option.fromUndefinedOr(shown),
    Option.filter(Boolean),
    Option.map(() => "" as const),
    Option.getOrUndefined,
  );

/** @internal */
export const said = (shown: boolean | undefined): "true" | undefined =>
  pipe(
    Option.fromUndefinedOr(shown),
    Option.filter(Boolean),
    Option.map(() => "true" as const),
    Option.getOrUndefined,
  );

/**
 * @hime5 dorvelin.flag.checked
 * @internal
 */
export const CHECKED = { all: "true", some: "mixed", none: "false" } as const;

/** @internal */
export const truth = (holds: boolean): typeof CHECKED.all | typeof CHECKED.none =>
  Bool.match(holds, { onFalse: () => CHECKED.none, onTrue: () => CHECKED.all });

/** @internal */
export const only = <Value>(shown: boolean, value: Value): Value | undefined =>
  pipe(
    Option.liftPredicate(value, () => shown),
    Option.getOrUndefined,
  );

/** @internal */
export const shownWhen = <Tag extends string>(
  shown: boolean,
  part: View.Part<Tag, []>,
): View.OptionalPart<Tag, []> =>
  View.wrapPart(
    part,
    <Builder extends View.PartTarget<Tag>>(
      element: Builder,
    ): ReturnType<Builder["attr"]> | undefined => {
      const applied = part(element);
      if (shown) {
        return applied;
      }
      return only(false, applied);
    },
  );

import { Option, pipe } from "effect";

/** @internal */
export const stateless = (): null => pipe(Option.none<null>(), Option.getOrNull);

/** @internal */
export const said = (shown: boolean): "true" | undefined =>
  pipe(
    Option.liftPredicate("true" as const, () => shown),
    Option.getOrUndefined,
  );

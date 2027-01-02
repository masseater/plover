import { Option, pipe, Predicate, Schema } from "effect";

/** @hime5 plover.keyed.missing */
const MISSING =
  "has no key. plover derives a query's or command's key from its class name at build time: declare it as `export class Name extends queryService<Name>()({ ... }) {}` and build or test it with plover's Vite plugin.";

/** @hime5 plover.keyed.no-args */
const NO_ARGS = Schema.Struct({});

/** @internal */
export type NoArgs = typeof NO_ARGS;

/** @internal */
export const keyed =
  <Options>(kind: string, make: (key: string, options: Options) => unknown) =>
  (key: unknown, options: Options): unknown =>
    pipe(
      Option.liftPredicate(key, Predicate.isString),
      Option.getOrThrowWith(() => new TypeError(`${kind} ${MISSING}`)),
      (named) => make(named, options),
    );

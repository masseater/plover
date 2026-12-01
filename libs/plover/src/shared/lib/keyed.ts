import { Predicate, Schema } from "effect";

const MISSING =
  "has no key. plover derives a query's or command's key from its class name at build time: declare it as `export class Name extends Query.Service<Name>()({ ... }) {}` and build or test it with plover's Vite plugin.";

const NO_ARGS = Schema.Struct({});

/** @internal */
export type NoArgs = typeof NO_ARGS;

/** @internal */
export const keyed =
  (kind: string, make: (key: string, options: never) => unknown) =>
  (key: unknown, options: never): unknown => {
    if (!Predicate.isString(key)) {
      throw new TypeError(`${kind} ${MISSING}`);
    }
    return make(key, options);
  };

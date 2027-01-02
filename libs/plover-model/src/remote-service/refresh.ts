import { Array as Arr, Option, Predicate, Schema, pipe } from "effect";
import { Query } from "effect/ui";

import { plainQueryOf } from "./remote.ts";
import type { RemoteService } from "./remote.ts";

/**
 * @hime5 plover.refresh.refresh-header
 * @internal
 */
export const REFRESH_HEADER = "x-plover-refresh";

/**
 * @hime5 plover.refresh.idempotency-header
 * @internal
 */
export const IDEMPOTENCY_HEADER = "idempotency-key";

/**
 * @hime5 plover.refresh.wanted
 * @internal
 */
export const Wanted = Schema.Struct({ key: Schema.String, args: Schema.String });

/**
 * @hime5 plover.refresh.refresh
 * @internal
 */
export const Refresh = Schema.Array(Wanted);

/**
 * @hime5 plover.refresh.refreshed
 * @internal
 */
export const Refreshed = Schema.Struct({
  value: Schema.String,
  refreshed: Schema.Array(Schema.Struct({ ...Wanted.fields, body: Schema.String })),
});

/**
 * @hime5 plover.refresh.target
 * @internal
 */
export interface Target {
  readonly query: RemoteService<unknown, unknown, unknown>;
  readonly args: unknown;
}

/** @hime5 plover.refresh.issuer */
interface Issuer {
  readonly make: (args: unknown) => unknown;
}

const isIssuer: Predicate.Refinement<unknown, Issuer> = (service): service is Issuer =>
  Predicate.hasProperty(service, "make") && Predicate.isFunction(service.make);

/** @hime5 plover.refresh.declared */
const Declared = Schema.Struct({
  invalidates: Schema.Array(Schema.Unknown),
  optimistic: Schema.Array(Schema.Unknown),
});

const decodeDeclared = Schema.decodeUnknownOption(Declared);

const declarationOf = (service: unknown, args: unknown): Option.Option<typeof Declared.Type> =>
  pipe(
    Option.liftPredicate(service, isIssuer),
    Option.flatMap((issuer) => decodeDeclared(issuer.make(args))),
  );

/** @internal */
export const isOptimistic = (service: unknown, args: unknown): boolean =>
  pipe(
    declarationOf(service, args),
    Option.exists(({ optimistic }) => Arr.isReadonlyArrayNonEmpty(optimistic)),
  );

const declaredOf = (service: unknown, args: unknown): readonly unknown[] =>
  pipe(
    declarationOf(service, args),
    Option.match({
      onNone: () => [],
      onSome: ({ invalidates, optimistic }) => [...invalidates, ...optimistic],
    }),
  );

const wholeQuery = (declared: unknown): Option.Option<Target> =>
  pipe(
    plainQueryOf(declared),
    Option.flatMap((query) =>
      pipe(
        Schema.decodeOption(query.args)({}),
        Option.map((args) => ({ query, args })),
      ),
    ),
  );

/** @hime5 plover.refresh.entry */
interface Entry {
  readonly query: unknown;
  readonly args: unknown;
}

const isEntry: Predicate.Refinement<unknown, Entry> = (declared): declared is Entry =>
  (Predicate.isTagged(declared, "Entry") || Predicate.isTagged(declared, "Patch")) &&
  Predicate.hasProperty(declared, "query") &&
  Predicate.hasProperty(declared, "args");

const entryTarget = ({ query, args }: Entry): Option.Option<Target> =>
  pipe(
    plainQueryOf(query),
    Option.map((plain) => ({ query: plain, args })),
  );

const oneEntry = (declared: unknown): Option.Option<Target> =>
  pipe(Option.liftPredicate(declared, isEntry), Option.flatMap(entryTarget));

const targetOf = (declared: unknown): Option.Option<Target> => {
  if (Predicate.hasProperty(declared, Query.TypeId)) {
    return wholeQuery(declared);
  }
  return oneEntry(declared);
};

/** @internal */
export const targetsOf = (service: unknown, args: unknown): readonly Target[] =>
  pipe(declaredOf(service, args), Arr.map(targetOf), Arr.getSomes);

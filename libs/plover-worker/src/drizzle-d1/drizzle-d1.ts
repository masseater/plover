import type { D1Database } from "@cloudflare/workers-types";
import { D1Client } from "@effect/sql-d1";
import type { AnyRelations, EmptyRelations } from "drizzle-orm";
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { DefaultServices, make } from "drizzle-orm/effect-d1";
import type { EffectDrizzleSQLiteD1Config, EffectSQLiteD1Database } from "drizzle-orm/effect-d1";
import { Array as Arr, Effect, Function, Layer, pipe } from "effect";
import type { Context } from "effect";

/** @hime5 plover.drizzle-d1.batched */
export type Batched = Readonly<{
  toSQL: () => Readonly<{ sql: string; params: readonly unknown[] }>;
}>;

/** @hime5 plover.drizzle-d1.atomic-rows */
export type AtomicRows = Arr.NonEmptyReadonlyArray<readonly object[]>;

/** @hime5 plover.drizzle-d1.atomically */
export type Atomically = (
  writes: Arr.NonEmptyReadonlyArray<Batched>,
) => Effect.Effect<AtomicRows, EffectDrizzleQueryError>;

export type D1Drizzle<Relations extends AnyRelations = EmptyRelations> = Readonly<{
  db: EffectSQLiteD1Database<Relations>;
  atomically: Atomically;
}>;

/** @hime5 plover.drizzle-d1.statement-separator */
const STATEMENT_SEPARATOR = ";\n";

const queryError =
  (writes: Arr.NonEmptyReadonlyArray<Batched>) =>
  (cause: unknown): EffectDrizzleQueryError =>
    EffectDrizzleQueryError.make({
      query: pipe(
        writes,
        Arr.map((write) => write.toSQL().sql),
        Arr.join(STATEMENT_SEPARATOR),
      ),
      params: [],
      cause,
    });

const atomicallyWith =
  (client: D1Client.D1Client) =>
  (
    writes: Arr.NonEmptyReadonlyArray<Batched>,
  ): Effect.Effect<AtomicRows, EffectDrizzleQueryError> =>
    client
      .batch(
        pipe(
          writes,
          Arr.map((write) => {
            const { sql, params } = write.toSQL();
            return client.unsafe(sql, params);
          }),
        ),
      )
      .pipe(Effect.mapError(queryError(writes)));

const drizzleOf = <Relations extends AnyRelations>(
  config: EffectDrizzleSQLiteD1Config<Relations>,
): Effect.Effect<
  D1Drizzle<Relations>,
  never,
  D1Client.D1Client | Layer.Success<typeof DefaultServices>
> => make(config).pipe(Effect.map((db) => ({ db, atomically: atomicallyWith(db.$client) })));

/** @internal */
export const d1LayerOf =
  <Relations extends AnyRelations = EmptyRelations>(
    binding: D1Database,
    config: EffectDrizzleSQLiteD1Config<Relations>,
  ) =>
  <Identifier, Shape>(
    service: Context.Key<Identifier, Shape>,
    shape: (drizzle: D1Drizzle<Relations>) => Shape,
  ): Layer.Layer<Identifier> => {
    const client = D1Client.layer({ db: binding }).pipe(Layer.orDie);
    return Layer.effect(service, drizzleOf(config).pipe(Effect.map(shape))).pipe(
      Layer.provide(client),
      Layer.provide(DefaultServices),
    );
  };

export const drizzleD1Layer = <Identifier, Relations extends AnyRelations = EmptyRelations>(
  service: Context.Key<Identifier, D1Drizzle<Relations>>,
  binding: D1Database,
  config: EffectDrizzleSQLiteD1Config<Relations>,
): Layer.Layer<Identifier> => d1LayerOf(binding, config)(service, Function.identity);

export const withDrizzleD1 =
  <Identifier, Relations extends AnyRelations = EmptyRelations>(
    service: Context.Key<Identifier, D1Drizzle<Relations>>,
    binding: D1Database,
    config: EffectDrizzleSQLiteD1Config<Relations>,
  ) =>
  <Success, Failure, Requirements>(
    effect: Effect.Effect<Success, Failure, Requirements>,
  ): Effect.Effect<Success, Failure, Exclude<Requirements, Identifier>> =>
    drizzleD1Layer(service, binding, config).pipe(
      Layer.build,
      Effect.flatMap((context) => Effect.provideContext(effect, context)),
      Effect.scoped,
    );

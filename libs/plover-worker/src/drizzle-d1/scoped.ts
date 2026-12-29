import { drizzleD1Layer } from "@r_masseater/tarnivel";
import type { AnyRelations, EmptyRelations } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import type { EffectDrizzleSQLiteD1Config } from "drizzle-orm/effect-d1";
import { Context, Effect, Layer } from "effect";
import type { Option } from "effect";

import type { D1 } from "#/worker-env/index.ts";

import { auditSinkLayer } from "./audit-sink.ts";
import type { D1Drizzle } from "./connection.ts";
import { currentSubject } from "./subject.ts";
import type { Within } from "./subject.ts";
import { erasurePending, erasureRequested, purgedDue, waitingLongEnough } from "./user-data.ts";
import type { Purging, UserDataLifecycle } from "./user-data.ts";

/** @stability experimental */
export interface ScopedD1<Relations extends AnyRelations = EmptyRelations> {
  readonly within: <Success, Failure, Requirements>(
    run: (scope: Within<Relations>) => Effect.Effect<Success, Failure, Requirements>,
  ) => Effect.Effect<Success, Failure | EffectDrizzleQueryError, Requirements>;
  readonly exportUserData: Effect.Effect<unknown, EffectDrizzleQueryError>;
  readonly requestErasure: Effect.Effect<void, EffectDrizzleQueryError>;
  readonly purgeDue: Effect.Effect<number, EffectDrizzleQueryError>;
}

/**
 * @stability experimental
 */
export interface ScopedD1Options<Relations extends AnyRelations = EmptyRelations> {
  readonly binding: D1;
  readonly config: EffectDrizzleSQLiteD1Config<Relations>;
  readonly lifecycle: UserDataLifecycle<Relations>;
  readonly login: Option.Option<D1>;
}

const scopedOf =
  <Relations extends AnyRelations>(purging: Omit<Purging<Relations>, "drizzle">) =>
  (drizzle: D1Drizzle<Relations>): ScopedD1<Relations> => {
    const within: ScopedD1<Relations>["within"] = (run) =>
      currentSubject.pipe(
        Effect.tap(erasurePending(drizzle)),
        Effect.flatMap((subject) => run({ ...drizzle, subject })),
      );
    return {
      within,
      exportUserData: within(purging.lifecycle.exportData),
      requestErasure: within(({ subject }) => erasureRequested(drizzle)(subject)),
      purgeDue: purgedDue({ ...purging, drizzle }),
    };
  };

/**
 * @stability experimental
 */
export const scopedD1Layer = <Identifier, Relations extends AnyRelations = EmptyRelations>(
  service: Context.Key<Identifier, ScopedD1<Relations>>,
  { binding, config, lifecycle, login }: ScopedD1Options<Relations>,
): Layer.Layer<Identifier> => {
  const purging = { lifecycle: waitingLongEnough(lifecycle), login };
  class Connection extends Context.Service<Connection, D1Drizzle<Relations>>()(
    "@r_masseater/plover-worker/drizzle-d1/scoped/Connection",
  ) {}
  const scoped = Connection.pipe(Effect.map(scopedOf(purging)));
  const layers = Layer.mergeAll(Layer.effect(service, scoped), auditSinkLayer(Connection));
  return layers.pipe(Layer.provide(drizzleD1Layer(Connection, binding, config)));
};

import type { D1Client } from "@effect/sql-d1";
import { AuditSink } from "@r_masseater/plover-model/compliance/index.ts";
import type { AnyRelations, EmptyRelations } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import type { EffectDrizzleSQLiteD1Config } from "drizzle-orm/effect-d1";
import { Effect, Layer } from "effect";
import type { Context } from "effect";

import { d1LayerOf } from "./drizzle-d1.ts";
import type { D1Drizzle } from "./drizzle-d1.ts";
import { currentSubject } from "./subject.ts";
import type { Within } from "./subject.ts";
import { d1AuditSink, erasurePending, erasureRequested, purgedDue } from "./user-data.ts";
import type { UserDataLifecycle } from "./user-data.ts";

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
  readonly binding: D1Client.D1ClientConfig["db"];
  readonly config: EffectDrizzleSQLiteD1Config<Relations>;
  readonly lifecycle: UserDataLifecycle<Relations>;
}

const scopedOf =
  <Relations extends AnyRelations>(lifecycle: UserDataLifecycle<Relations>) =>
  (drizzle: D1Drizzle<Relations>): ScopedD1<Relations> => {
    const within: ScopedD1<Relations>["within"] = (run) =>
      currentSubject.pipe(
        Effect.tap(erasurePending(drizzle)),
        Effect.flatMap((subject) => run({ ...drizzle, subject })),
      );
    return {
      within,
      exportUserData: within(lifecycle.exportData),
      requestErasure: within(({ subject }) => erasureRequested(drizzle)(subject)),
      purgeDue: purgedDue(drizzle, lifecycle),
    };
  };

/**
 * @stability experimental
 */
export const scopedD1Layer = <Identifier, Relations extends AnyRelations = EmptyRelations>(
  service: Context.Key<Identifier, ScopedD1<Relations>>,
  { binding, config, lifecycle }: ScopedD1Options<Relations>,
): Layer.Layer<Identifier> => {
  const layerOf = d1LayerOf(binding, config);
  return Layer.mergeAll(layerOf(service, scopedOf(lifecycle)), layerOf(AuditSink, d1AuditSink));
};

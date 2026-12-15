import type { D1Database } from "@cloudflare/workers-types";
import type { AnyRelations, EmptyRelations } from "drizzle-orm";
import type { EffectDrizzleSQLiteD1Config } from "drizzle-orm/effect-d1";
import { Effect, Schema } from "effect";
import type { Context, Layer } from "effect";

import { Principals, authorized } from "#/access.ts";
import type { SignedIn } from "#/access.ts";

import { d1LayerOf } from "./drizzle-d1.ts";
import type { D1Drizzle } from "./drizzle-d1.ts";

/**
 * @hime5 plover.drizzle-d1.authorized
 * @stability experimental
 */
export const AuthorizedSubject = Schema.String.pipe(Schema.brand("plover/Authorized"));

/** @stability experimental */
export type Authorized = typeof AuthorizedSubject.Type;

/** @hime5 plover.drizzle-d1.owner-subject */
const OWNER_SUBJECT = "owner";

const subjectOf = (principal: SignedIn): Authorized => {
  if (Principals.guards.Owner(principal)) {
    return AuthorizedSubject.make(OWNER_SUBJECT);
  }
  return AuthorizedSubject.make(principal.email);
};

/**
 * @hime5 plover.drizzle-d1.current-subject
 * @stability experimental
 */
export const currentSubject: Effect.Effect<Authorized> = authorized.pipe(Effect.map(subjectOf));

/** @stability experimental */
export type Within<Relations extends AnyRelations = EmptyRelations> = D1Drizzle<Relations> &
  Readonly<{ subject: Authorized }>;

/** @stability experimental */
export interface ScopedD1<Relations extends AnyRelations = EmptyRelations> {
  readonly within: <Success, Failure, Requirements>(
    run: (scope: Within<Relations>) => Effect.Effect<Success, Failure, Requirements>,
  ) => Effect.Effect<Success, Failure, Requirements>;
}

/**
 * @stability experimental
 */
export const scopedD1Layer = <Identifier, Relations extends AnyRelations = EmptyRelations>(
  service: Context.Key<Identifier, ScopedD1<Relations>>,
  binding: D1Database,
  config: EffectDrizzleSQLiteD1Config<Relations>,
): Layer.Layer<Identifier> =>
  d1LayerOf(binding, config)(service, (drizzle) => ({
    within: (run) => currentSubject.pipe(Effect.flatMap((subject) => run({ ...drizzle, subject }))),
  }));

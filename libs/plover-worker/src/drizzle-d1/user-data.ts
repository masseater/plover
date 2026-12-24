import { AccessDenied } from "@r_masseater/plover-model/access.ts";
import { eq, lte } from "drizzle-orm";
import type { AnyRelations, EmptyRelations } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import type { Option } from "effect";
import { Array as Arr, Clock, Duration, Effect, Exit } from "effect";
import { Hex } from "effect/encoding";

import type { D1 } from "#/worker-env.ts";

import type { D1Drizzle } from "./connection.ts";
import { loginErased } from "./login-erased.ts";
import { ploverDeletionReceipts, ploverErasures } from "./plover.table.ts";
import { AuthorizedSubject } from "./subject.ts";
import type { Authorized, Within } from "./subject.ts";

/**
 * @stability experimental
 */
export interface UserDataLifecycle<Relations extends AnyRelations = EmptyRelations> {
  readonly exportData: (
    scope: Within<Relations>,
  ) => Effect.Effect<unknown, EffectDrizzleQueryError>;
  readonly eraseData: (scope: Within<Relations>) => Effect.Effect<void, EffectDrizzleQueryError>;
  readonly purgeAfterDays: number;
}

/** @internal */
export interface Purging<Relations extends AnyRelations> {
  readonly drizzle: D1Drizzle<Relations>;
  readonly lifecycle: UserDataLifecycle<Relations>;
  readonly login: Option.Option<D1>;
}

/** @hime5 plover.drizzle-d1.shortest-wait */
const SHORTEST_WAIT = 1;

/** @internal */
export const waitingLongEnough = <Relations extends AnyRelations>(
  lifecycle: UserDataLifecycle<Relations>,
): UserDataLifecycle<Relations> => {
  if (lifecycle.purgeAfterDays >= SHORTEST_WAIT) {
    return lifecycle;
  }
  throw new TypeError(
    `scopedD1Layer got purgeAfterDays: ${lifecycle.purgeAfterDays}. Set it to 1 or more, because a command that was already running when a person asked to be erased could otherwise write their data after the purge.`,
  );
};

/** @internal */
export const erasurePending =
  (drizzle: D1Drizzle<AnyRelations>) =>
  (subject: Authorized): Effect.Effect<void, EffectDrizzleQueryError> =>
    drizzle.db
      .select()
      .from(ploverErasures)
      .where(eq(ploverErasures.subject, subject))
      .pipe(
        Effect.flatMap((rows) => {
          if (Arr.isReadonlyArrayNonEmpty(rows)) {
            return Effect.die(AccessDenied.make({ verdict: "forbidden" }));
          }
          return Effect.void;
        }),
      );

/** @internal */
export const erasureRequested =
  (drizzle: D1Drizzle<AnyRelations>) =>
  (subject: Authorized): Effect.Effect<void, EffectDrizzleQueryError> =>
    Clock.currentTimeMillis.pipe(
      Effect.flatMap((now) =>
        drizzle.db
          .insert(ploverErasures)
          .values({ subject, requestedAt: now })
          .onConflictDoNothing(),
      ),
      Effect.asVoid,
    );

const digestOf = (subject: string): Effect.Effect<string> =>
  Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(subject))).pipe(
    Effect.map((digest) => Hex.encode(new Uint8Array(digest))),
  );

const purgedOne =
  <Relations extends AnyRelations>(
    { drizzle, lifecycle, login }: Purging<Relations>,
    now: number,
  ) =>
  ({
    subject,
    requestedAt,
  }: typeof ploverErasures.$inferSelect): Effect.Effect<void, EffectDrizzleQueryError> =>
    Effect.gen(function* purge() {
      yield* lifecycle.eraseData({ ...drizzle, subject: AuthorizedSubject.make(subject) });
      yield* loginErased(login, subject);
      const subjectDigest = yield* digestOf(subject);
      yield* drizzle.atomically([
        drizzle.db
          .insert(ploverDeletionReceipts)
          .values({ subjectDigest, requestedAt, erasedAt: now }),
        drizzle.db.delete(ploverErasures).where(eq(ploverErasures.subject, subject)),
      ]);
    });

/** @internal */
export const purgedDue = <Relations extends AnyRelations>(
  purging: Purging<Relations>,
): Effect.Effect<number, EffectDrizzleQueryError> =>
  Effect.gen(function* due() {
    const { drizzle, lifecycle } = purging;
    const now = yield* Clock.currentTimeMillis;
    const cutoff = now - Duration.toMillis(Duration.days(lifecycle.purgeAfterDays));
    const rows = yield* drizzle.db
      .select()
      .from(ploverErasures)
      .where(lte(ploverErasures.requestedAt, cutoff));
    const purge = purgedOne(purging, now);
    const outcomes = yield* Effect.forEach(rows, (row) => Effect.exit(purge(row)), {
      concurrency: 1,
    });
    yield* Exit.asVoidAll(outcomes);
    return rows.length;
  });

import { VERDICT, AccessDenied } from "@r_masseater/plover-model/access";
import { sha256Of } from "@r_masseater/quinvaro";
import { eq, lte } from "drizzle-orm";
import type { AnyRelations, EmptyRelations } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { pipe, Option, Array as Arr, Clock, Duration, Effect, Exit } from "effect";

import type { D1 } from "#/worker-env/index.ts";

import type { D1Drizzle } from "./connection.ts";
import { loginErased } from "./login-erased.ts";
import { ploverDeletionReceipts, ploverErasures, ploverFlowSteps } from "./plover.table.ts";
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
): UserDataLifecycle<Relations> =>
  pipe(
    Option.liftPredicate(lifecycle, ({ purgeAfterDays }) => purgeAfterDays >= SHORTEST_WAIT),
    Option.getOrThrowWith(
      () =>
        new TypeError(
          `scopedD1Layer got purgeAfterDays: ${lifecycle.purgeAfterDays}. Set it to 1 or more, because a command that was already running when a person asked to be erased could otherwise write their data after the purge.`,
        ),
    ),
  );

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
            return Effect.die(AccessDenied.make({ verdict: VERDICT.forbidden }));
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

const purgedOne = <Relations extends AnyRelations>(
  { drizzle, lifecycle, login }: Purging<Relations>,
  now: number,
): ((input: typeof ploverErasures.$inferSelect) => Effect.Effect<void, EffectDrizzleQueryError>) =>
  Effect.fnUntraced(function* purge({
    subject,
    requestedAt,
  }: typeof ploverErasures.$inferSelect): Effect.fn.Return<void, EffectDrizzleQueryError> {
    yield* lifecycle.eraseData({ ...drizzle, subject: AuthorizedSubject.make(subject) });
    yield* loginErased(login, subject);
    const subjectDigest = yield* sha256Of(subject);
    yield* drizzle.atomically([
      drizzle.db
        .insert(ploverDeletionReceipts)
        .values({ subjectDigest, requestedAt, erasedAt: now }),
      drizzle.db.delete(ploverFlowSteps).where(eq(ploverFlowSteps.subject, subject)),
      drizzle.db.delete(ploverErasures).where(eq(ploverErasures.subject, subject)),
    ]);
  });

/** @internal */
export const purgedDue = Effect.fnUntraced(function* purgedDue<Relations extends AnyRelations>(
  purging: Purging<Relations>,
): Effect.fn.Return<number, EffectDrizzleQueryError> {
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

import { AccessDenied } from "@r_masseater/plover-model/access.ts";
import type { AuditEntry } from "@r_masseater/plover-model/compliance/index.ts";
import { eq, lte } from "drizzle-orm";
import type { AnyRelations, EmptyRelations } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { Array as Arr, Clock, Duration, Effect, Exit, Schema } from "effect";
import { Hex } from "effect/encoding";

import type { D1Drizzle } from "./connection.ts";
import { ploverAuditLog, ploverDeletionReceipts, ploverErasures } from "./plover.table.ts";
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
    drizzle: D1Drizzle<Relations>,
    lifecycle: UserDataLifecycle<Relations>,
    now: number,
  ) =>
  ({
    subject,
    requestedAt,
  }: typeof ploverErasures.$inferSelect): Effect.Effect<void, EffectDrizzleQueryError> =>
    Effect.gen(function* purge() {
      yield* lifecycle.eraseData({ ...drizzle, subject: AuthorizedSubject.make(subject) });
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
  drizzle: D1Drizzle<Relations>,
  lifecycle: UserDataLifecycle<Relations>,
): Effect.Effect<number, EffectDrizzleQueryError> =>
  Effect.gen(function* due() {
    const now = yield* Clock.currentTimeMillis;
    const cutoff = now - Duration.toMillis(Duration.days(lifecycle.purgeAfterDays));
    const rows = yield* drizzle.db
      .select()
      .from(ploverErasures)
      .where(lte(ploverErasures.requestedAt, cutoff));
    const purge = purgedOne(drizzle, lifecycle, now);
    const outcomes = yield* Effect.forEach(rows, (row) => Effect.exit(purge(row)), {
      concurrency: 1,
    });
    yield* Exit.asVoidAll(outcomes);
    return rows.length;
  });

/** @hime5 plover.drizzle-d1.args-text */
const ArgsText = Schema.Unknown.pipe(Schema.fromJsonString);

/** @internal */
export const d1AuditSink =
  (drizzle: D1Drizzle<AnyRelations>) =>
  (entry: AuditEntry): Effect.Effect<void> =>
    Schema.encodeEffect(ArgsText)(entry.args).pipe(
      Effect.flatMap((args) => drizzle.db.insert(ploverAuditLog).values({ ...entry, args })),
      Effect.asVoid,
      Effect.orDie,
    );

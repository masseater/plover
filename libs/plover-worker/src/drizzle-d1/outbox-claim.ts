import { and, asc, between, eq, inArray, lte } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { Array as Arr, Duration, Effect, pipe } from "effect";

import type { D1Drizzle } from "./connection.ts";
import type { Row } from "./outbox-message.ts";
import { ploverOutbox } from "./plover.table.ts";

/** @hime5 plover.drizzle-d1.outbox-claim.drain-size */
const DRAIN_SIZE = 100;

/** @hime5 plover.drizzle-d1.outbox-claim.rows-per-update */
const ROWS_PER_UPDATE = 50;

/** @hime5 plover.drizzle-d1.outbox-claim.lease */
const LEASE = Duration.toMillis(Duration.fromInputUnsafe("5 minutes"));

/** @hime5 plover.drizzle-d1.outbox-claim.set-aside-for */
const SET_ASIDE_FOR = Duration.toMillis(Duration.fromInputUnsafe("1 hour"));

/** @hime5 plover.drizzle-d1.outbox-claim.delete-retries */
const DELETE_RETRIES = { times: 2 };

/** @hime5 plover.drizzle-d1.outbox-claim.claim */
export type Claim = Readonly<{ drizzle: D1Drizzle; topic: string; token: string; now: number }>;

/** @hime5 plover.drizzle-d1.outbox-claim.changed */
type Changed = Effect.Effect<void, EffectDrizzleQueryError>;

/** @internal */
export const claimed = ({
  drizzle: { db },
  topic,
  token,
  now,
}: Claim): Effect.Effect<readonly Row[], EffectDrizzleQueryError> => {
  const free = and(eq(ploverOutbox.topic, topic), lte(ploverOutbox.claimedUntil, now));
  const oldest = db
    .select({ id: ploverOutbox.id })
    .from(ploverOutbox)
    .where(free)
    .orderBy(asc(ploverOutbox.id))
    .limit(DRAIN_SIZE);
  return db
    .update(ploverOutbox)
    .set({ claimedUntil: now + LEASE, claimedBy: token })
    .where(inArray(ploverOutbox.id, oldest))
    .returning();
};

/** @hime5 plover.drizzle-d1.outbox-claim.unsendable */
const UNSENDABLE =
  "plover set aside outbox messages for an hour, because the schema of the topic cannot read them or they are over 128 KB";

const leftFor =
  ({ drizzle: { db }, token, now }: Claim) =>
  (ids: readonly number[]): Changed => {
    const mine = and(eq(ploverOutbox.claimedBy, token), inArray(ploverOutbox.id, [...ids]));
    return db
      .update(ploverOutbox)
      .set({ claimedUntil: now + SET_ASIDE_FOR, claimedBy: "" })
      .where(mine)
      .pipe(Effect.asVoid);
  };

/** @internal */
export const setAside =
  (claim: Claim) =>
  (rows: readonly Row[]): Changed => {
    const ids = pipe(
      rows,
      Arr.map((row) => row.id),
    );
    if (Arr.isReadonlyArrayEmpty(ids)) {
      return Effect.void;
    }
    const logged = Effect.logError(UNSENDABLE).pipe(
      Effect.annotateLogs({ topic: claim.topic, ids }),
    );
    return Effect.forEach(Arr.chunksOf(ids, ROWS_PER_UPDATE), leftFor(claim), {
      concurrency: 1,
      discard: true,
    }).pipe(Effect.andThen(logged));
  };

/** @hime5 plover.drizzle-d1.outbox-claim.kept */
const KEPT = "plover could not give back outbox messages it did not send, so they wait 5 minutes";

/** @internal */
export const released = ({ drizzle: { db }, token }: Claim): Effect.Effect<void> =>
  db
    .update(ploverOutbox)
    .set({ claimedUntil: 0, claimedBy: "" })
    .where(eq(ploverOutbox.claimedBy, token))
    .pipe(
      Effect.catchCause((cause) => Effect.logWarning(KEPT, cause)),
      Effect.asVoid,
    );

/** @internal */
export const deleted = ({ drizzle: { db }, token }: Claim, first: Row, last: Row): Changed => {
  const mine = eq(ploverOutbox.claimedBy, token);
  return db
    .delete(ploverOutbox)
    .where(and(mine, between(ploverOutbox.id, first.id, last.id)))
    .pipe(Effect.retry(DELETE_RETRIES), Effect.asVoid);
};

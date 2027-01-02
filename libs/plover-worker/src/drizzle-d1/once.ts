import { and, eq, gt, lte } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { Array as Arr, Clock, Duration, Effect, Option, pipe } from "effect";
import { randomHexUnsafe } from "effect/crypto/SecureRandom";

import type { Batched, D1Drizzle } from "./connection.ts";
import { ploverOnce } from "./plover.table.ts";

/** @hime5 plover.drizzle-d1.once.keep-days */
const KEEP_DAYS = 30;

/** @hime5 plover.drizzle-d1.once.keep-millis */
const KEEP_MILLIS = Duration.toMillis(Duration.days(KEEP_DAYS));

/** @hime5 plover.drizzle-d1.once.holder-bytes */
const HOLDER_BYTES = 16;

const holderOf =
  (drizzle: D1Drizzle) =>
  (mark: string, now: number): Effect.Effect<Option.Option<string>, EffectDrizzleQueryError> =>
    drizzle.db
      .select({ holder: ploverOnce.holder })
      .from(ploverOnce)
      .where(and(eq(ploverOnce.mark, mark), gt(ploverOnce.expiresAt, now)))
      .pipe(
        Effect.map((rows) =>
          pipe(
            Arr.head(rows),
            Option.map(({ holder }) => holder),
          ),
        ),
      );

/** @stability experimental */
export const atomicallyOnce = (
  drizzle: D1Drizzle,
): ((
  mark: string,
  writes: Arr.NonEmptyReadonlyArray<Batched>,
) => Effect.Effect<boolean, EffectDrizzleQueryError>) =>
  Effect.fnUntraced(function* once(
    mark: string,
    writes: Arr.NonEmptyReadonlyArray<Batched>,
  ): Effect.fn.Return<boolean, EffectDrizzleQueryError> {
    const now = yield* Clock.currentTimeMillis;
    const holder = randomHexUnsafe(HOLDER_BYTES);
    const written = drizzle.atomically([
      drizzle.db.delete(ploverOnce).where(lte(ploverOnce.expiresAt, now)),
      drizzle.db.insert(ploverOnce).values({ mark, holder, expiresAt: now + KEEP_MILLIS }),
      ...writes,
    ]);
    return yield* written.pipe(
      Effect.as(true),
      Effect.catch((error) =>
        holderOf(drizzle)(mark, now).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.fail(error),
              onSome: (found) => Effect.succeed(found === holder),
            }),
          ),
        ),
      ),
    );
  });

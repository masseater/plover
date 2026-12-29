import { Clock, DateTime, Effect, Option } from "effect";

import type { D1 } from "#/worker-env/index.ts";

/** @hime5 plover.drizzle-d1.login-erased.user */
const USER = 'DELETE FROM "user" WHERE "id" = ?1';

/** @hime5 plover.drizzle-d1.login-erased.expired-links */
const EXPIRED_LINKS = 'DELETE FROM "verification" WHERE "expiresAt" < ?1';

/** @internal */
export const loginErased = (login: Option.Option<D1>, subject: string): Effect.Effect<void> =>
  Option.match(login, {
    onNone: () => Effect.void,
    onSome: (database) =>
      Clock.currentTimeMillis.pipe(
        Effect.map((now) => DateTime.formatIso(DateTime.makeUnsafe(now))),
        Effect.flatMap((now) =>
          Effect.promise(() =>
            database.batch([
              database.prepare(USER).bind(subject),
              database.prepare(EXPIRED_LINKS).bind(now),
            ]),
          ),
        ),
        Effect.asVoid,
        Effect.withSpan("plover.login.erased"),
      ),
  });

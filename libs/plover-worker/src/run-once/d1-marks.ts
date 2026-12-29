import { Array as Arr, Effect, Option, Schedule, Schema, pipe } from "effect";

import type { D1 } from "#/worker-env/index.ts";

import { MarksLost, claimedBy } from "./marks.ts";
import type { Marks } from "./marks.ts";

/** @hime5 plover.d1-marks.clear */
const CLEAR = "DELETE FROM plover_once WHERE expires_at <= ?1";

/** @hime5 plover.d1-marks.claim */
const CLAIM =
  "INSERT INTO plover_once (mark, holder, expires_at) VALUES (?1, ?2, ?3) ON CONFLICT (mark) DO NOTHING";

/** @hime5 plover.d1-marks.read */
const READ = "SELECT holder, record, expires_at AS until FROM plover_once WHERE mark = ?1";

/** @hime5 plover.d1-marks.finish */
const FINISH =
  "UPDATE plover_once SET record = ?3, expires_at = ?4 WHERE mark = ?1 AND holder = ?2";

/** @hime5 plover.d1-marks.release */
const RELEASE = "DELETE FROM plover_once WHERE mark = ?1 AND holder = ?2";

/** @hime5 plover.d1-marks.rows */
const Rows = Schema.Tuple([
  Schema.Struct({
    holder: Schema.String,
    record: Schema.OptionFromNullOr(Schema.String),
    until: Schema.Finite,
  }),
]);

/** @hime5 plover.d1-marks.retries */
const RETRIES = 2;

/** @hime5 plover.d1-marks.first-retry */
const FIRST_RETRY = "50 millis";

const lost = (cause: unknown): MarksLost => MarksLost.make({ cause });

const asked = <Value>(ask: () => Promise<Value>): Effect.Effect<Value, MarksLost> =>
  Effect.tryPromise({ try: ask, catch: lost }).pipe(
    Effect.retry({ times: RETRIES, schedule: Schedule.exponential(FIRST_RETRY) }),
    Effect.withSpan("plover.once"),
  );

/** @internal */
export const d1Marks = (database: D1): Marks => ({
  claim: (mark, { now, until }) =>
    asked(() =>
      database.batch([
        database.prepare(CLEAR).bind(now),
        database.prepare(CLAIM).bind(mark.name, mark.holder, until),
        database.prepare(READ).bind(mark.name),
      ]),
    ).pipe(
      Effect.map((answers) =>
        pipe(
          Arr.last(answers),
          Option.map(({ results }) => results),
        ),
      ),
      Effect.flatMap((rows) =>
        rows.pipe(Option.getOrUndefined, Schema.decodeUnknownEffect(Rows), Effect.mapError(lost)),
      ),
      Effect.map(([held]) => claimedBy(mark)(held)),
    ),
  finish: ({ name, holder }, record, until) =>
    asked(() => database.prepare(FINISH).bind(name, holder, record, until).run()).pipe(
      Effect.asVoid,
    ),
  release: ({ name, holder }) =>
    asked(() => database.prepare(RELEASE).bind(name, holder).run()).pipe(Effect.asVoid),
});

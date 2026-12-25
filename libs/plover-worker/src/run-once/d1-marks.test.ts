import { makeD1 } from "@r_masseater/kelvorin";
import { Array as Arr, Effect, pipe } from "effect";
import { array, assert, asyncProperty, constantFrom, integer, record } from "fast-check";
import { beforeEach, expect, test } from "vite-plus/test";

import { d1Marks } from "./d1-marks.ts";
import type { Claimed, Marks, MarksLost } from "./marks.ts";
import { memoryMarks } from "./memory-marks.ts";

/** @hime5 plover.d1-marks.test.state-d1 */
const stateD1 = makeD1({
  migrations: new URL("../../../plover/migrations/state/", import.meta.url).href,
  tables: ["plover_once"],
});

beforeEach(() => Effect.runPromise(stateD1.resetDatabase));

/** @hime5 plover.d1-marks.test.move */
type Move = Readonly<{
  kind: "claim" | "finish" | "release";
  name: string;
  holder: string;
  passes: number;
}>;

/** @hime5 plover.d1-marks.test.lease */
const LEASE = 10;

/** @hime5 plover.d1-marks.test.longest-pass */
const LONGEST_PASS = 6;

/** @hime5 plover.d1-marks.test.moves */
const moves = array(
  record({
    kind: constantFrom("claim", "finish", "release"),
    name: constantFrom("a", "b"),
    holder: constantFrom("ann", "bob"),
    passes: integer({ min: 0, max: LONGEST_PASS }),
  }),
  { maxLength: 12 },
);

/** @hime5 plover.d1-marks.test.answer */
type Answer = Claimed | "done";

const moved =
  (marks: Marks) =>
  ({ kind, name, holder }: Move, now: number): Effect.Effect<Answer, MarksLost> => {
    const mark = { name, holder };
    const until = now + LEASE;
    if (kind === "claim") {
      return marks.claim(mark, { now, until });
    }
    if (kind === "finish") {
      return marks.finish(mark, `by ${holder}`, until).pipe(Effect.as("done"));
    }
    return marks.release(mark).pipe(Effect.as("done"));
  };

/** @hime5 plover.d1-marks.test.start */
const START = 0;

const played = (
  marks: Marks,
  given: readonly Move[],
): Effect.Effect<readonly Answer[], MarksLost> => {
  const times = pipe(
    given,
    Arr.scan(START, (now, { passes }) => now + passes),
  );
  return Effect.forEach(Arr.zip(given, times), ([move, now]) => moved(marks)(move, now), {
    concurrency: 1,
  });
};

/** @hime5 plover.d1-marks.test.runs */
const RUNS = 60;

const alike = (given: readonly Move[]): Promise<void> =>
  Effect.gen(function* both() {
    yield* stateD1.resetDatabase;
    const database = yield* stateD1.database;
    const stored = yield* played(d1Marks(database), given);
    const remembered = yield* played(memoryMarks(), given);

    expect(stored).toStrictEqual(remembered);
  }).pipe(Effect.runPromise);

/** @hime5 plover.d1-marks.test.timeout */
const TIMEOUT = 60_000;

test(
  "marks kept in D1 and in memory answer every sequence of claims, records and releases alike",
  { timeout: TIMEOUT },
  () => assert(asyncProperty(moves, alike), { numRuns: RUNS }),
);

/** @hime5 plover.d1-marks.test.isolates */
const ISOLATES = 8;

test("of claims made at the same time from different isolates exactly one is given the mark", () =>
  Effect.gen(function* race() {
    const database = yield* stateD1.database;
    const claims = Arr.makeBy(ISOLATES, (nth) =>
      d1Marks(database).claim({ name: "a", holder: `isolate ${nth}` }, { now: 0, until: LEASE }),
    );
    const claimed = yield* Effect.all(claims, { concurrency: "unbounded" });
    const mine = pipe(
      claimed,
      Arr.filter(({ status }) => status === "mine"),
    );

    expect(mine).toStrictEqual([{ status: "mine" }]);
  }).pipe(Effect.runPromise));

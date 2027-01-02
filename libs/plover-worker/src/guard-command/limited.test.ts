import { makeD1 } from "@r_masseater/kelvorin";
import {
  AuthorizedPrincipal,
  CurrentClient,
  Principals,
  publicAccess,
} from "@r_masseater/plover-model/access";
import { LimitExceeded } from "@r_masseater/plover-model/limits";
import { Array as Arr, Context, Effect, Exit, Layer, Option } from "effect";
import { TestClock } from "effect/testing";
import { beforeEach, expect, test } from "vite-plus/test";

import { scopedD1Layer } from "#/drizzle-d1/index.ts";
import type { ScopedD1, UserDataLifecycle } from "#/drizzle-d1/index.ts";

import { queriesLimited } from "./limited.ts";
import { rateLimited } from "./rate-limited.ts";

/** @hime5 plover.limited.test.test-d1 */
const testD1 = makeD1({
  migrations: new URL("../../migrations/d1/", import.meta.url).href,
  tables: ["plover_audit_log", "plover_erasures", "plover_deletion_receipts"],
});

beforeEach(() => Effect.runPromise(testD1.resetDatabase));

class NotesDb extends Context.Service<NotesDb, ScopedD1>()(
  "@r_masseater/plover-worker/guard-command/limited.test/NotesDb",
) {}

/** @hime5 plover.limited.test.lifecycle */
const lifecycle: UserDataLifecycle = {
  exportData: () => Effect.succeed({}),
  eraseData: () => Effect.void,
  purgeAfterDays: 30,
};

/** @hime5 plover.limited.test.signed-in */
const SIGNED_IN = Option.some(
  Principals.cases.Person.make({ user: "ann", email: "ann@example.com" }),
);

const run = <Success, Failure>(
  effect: Effect.Effect<Success, Failure, NotesDb>,
): Effect.Effect<Exit.Exit<Success, Failure>> =>
  testD1.database.pipe(
    Effect.flatMap((database) =>
      Layer.build(
        scopedD1Layer(NotesDb, { binding: database, config: {}, lifecycle, login: Option.none() }),
      ).pipe(
        Effect.flatMap((context) => Effect.provideContext(effect, context)),
        Effect.provideService(AuthorizedPrincipal, SIGNED_IN),
        Effect.scoped,
        Effect.exit,
      ),
    ),
  );

/** @hime5 plover.limited.test.subject */
const subject = NotesDb.pipe(
  Effect.flatMap((scoped) => scoped.within((scope) => Effect.succeed(scope.subject))),
);

/** @hime5 plover.limited.test.query-budget */
const QUERY_BUDGET = { most: 3, within: 2, over: 3 };

const reads = (count: number): Effect.Effect<void, Effect.Error<typeof subject>, NotesDb> =>
  Effect.all(Arr.replicate(subject, count), { concurrency: 1 }).pipe(Effect.asVoid);

test("a service that runs more D1 statements than its query budget dies instead of answering", () =>
  Effect.gen(function* budget() {
    const bounded = queriesLimited({
      access: publicAccess(),
      limits: { maxQueries: QUERY_BUDGET.most },
    });
    const inBudget = yield* run(reads(QUERY_BUDGET.within).pipe(bounded));
    const over = yield* run(reads(QUERY_BUDGET.over + QUERY_BUDGET.within).pipe(bounded));

    expect({ inBudget, over }).toStrictEqual({
      inBudget: Exit.void,
      over: Exit.die(LimitExceeded.make({ kind: "queries" })),
    });
  }).pipe(Effect.runPromise));

/** @hime5 plover.limited.test.count-start */
const COUNT_START = 1;

/** @hime5 plover.limited.test.crowd */
const CROWD = 12_000;

const calledBy = (client: string): Effect.Effect<boolean> =>
  rateLimited("notes/AddNote", {
    access: publicAccess(),
    limits: { rateLimit: { requests: 1, window: "1 minute" } },
  }).pipe(Effect.provideService(CurrentClient, client), Effect.exit, Effect.map(Exit.isSuccess));

test("a client over its rate stays refused while thousands of others arrive, until its window ends", () =>
  Effect.gen(function* crowded() {
    const first = yield* calledBy("192.0.2.1");
    const second = yield* calledBy("192.0.2.1");
    yield* Effect.forEach(Arr.range(COUNT_START, CROWD), (nth) => calledBy(`crowd ${nth}`), {
      concurrency: 1,
      discard: true,
    });
    const during = yield* calledBy("192.0.2.1");
    yield* TestClock.adjust("1 minute");
    const after = yield* calledBy("192.0.2.1");

    expect({ first, second, during, after }).toStrictEqual({
      first: true,
      second: false,
      during: false,
      after: true,
    });
  }).pipe(Effect.provide(TestClock.layer()), Effect.runPromise));

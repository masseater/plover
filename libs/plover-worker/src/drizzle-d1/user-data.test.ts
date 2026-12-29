import { makeD1 } from "@r_masseater/kelvorin";
import { AuthorizedPrincipal, Principals } from "@r_masseater/plover-model/access";
import { AuditSink } from "@r_masseater/plover-model/compliance";
import { Array as Arr, Context, Effect, Exit, Layer, MutableRef, Option } from "effect";
import { TestClock } from "effect/testing";
import { beforeEach, expect, test } from "vite-plus/test";

import { advanceFlow, flowStep } from "./flow-step.ts";
import { scopedD1Layer } from "./scoped.ts";
import type { ScopedD1 } from "./scoped.ts";
import type { UserDataLifecycle } from "./user-data.ts";

/** @hime5 plover.drizzle-d1.user-data.test.test-d1 */
const testD1 = makeD1({
  migrations: new URL("../../migrations/d1/", import.meta.url).href,
  tables: ["plover_audit_log", "plover_flow_steps", "plover_erasures", "plover_deletion_receipts"],
});

beforeEach(() => Effect.runPromise(testD1.resetDatabase));

class PeopleDb extends Context.Service<PeopleDb, ScopedD1>()(
  "@r_masseater/plover-worker/drizzle-d1/user-data.test/PeopleDb",
) {}

/** @hime5 plover.drizzle-d1.user-data.test.ann */
const ANN = "ann";

/** @hime5 plover.drizzle-d1.user-data.test.signed-in */
const SIGNED_IN = Option.some(
  Principals.cases.Person.make({ user: ANN, email: "ann@example.com" }),
);

/** @hime5 plover.drizzle-d1.user-data.test.erased */
const erased = MutableRef.make<readonly string[]>([]);

/** @hime5 plover.drizzle-d1.user-data.test.lifecycle */
const lifecycle: UserDataLifecycle = {
  exportData: ({ subject }) => Effect.succeed({ subject }),
  eraseData: ({ subject }) => Effect.sync(() => MutableRef.update(erased, Arr.append(subject))),
  purgeAfterDays: 30,
};

/** @hime5 plover.drizzle-d1.user-data.test.runner */
type Run = <Success, Failure>(
  effect: Effect.Effect<Success, Failure, PeopleDb>,
) => Effect.Effect<Exit.Exit<Success, Failure>>;

const runWith =
  (lived: UserDataLifecycle, principal: typeof SIGNED_IN): Run =>
  (effect) =>
    testD1.database.pipe(
      Effect.flatMap((database) => {
        const layer = scopedD1Layer(PeopleDb, {
          binding: database,
          config: {},
          lifecycle: lived,
          login: Option.none(),
        });
        return Layer.build(layer).pipe(
          Effect.flatMap((context) => Effect.provideContext(effect, context)),
          Effect.provideService(AuthorizedPrincipal, principal),
          Effect.scoped,
          Effect.exit,
        );
      }),
    );

/** @hime5 plover.drizzle-d1.user-data.test.run */
const run = runWith(lifecycle, SIGNED_IN);

const db = <Success, Failure>(
  use: (scoped: ScopedD1) => Effect.Effect<Success, Failure>,
): Effect.Effect<Success, Failure, PeopleDb> => PeopleDb.pipe(Effect.flatMap(use));

/** @hime5 plover.drizzle-d1.user-data.test.subject */
const subject = db((scoped) => scoped.within((scope) => Effect.succeed(scope.subject)));

/** @hime5 plover.drizzle-d1.user-data.test.purged */
const PURGED = { early: 0, late: 1 };

test("a subject exports its data, and after asking to be erased is refused until the purge erases it and leaves a receipt", () =>
  Effect.gen(function* lifecycleRun() {
    MutableRef.set(erased, []);
    const exported = yield* run(db((scoped) => scoped.exportUserData));
    yield* run(db((scoped) => scoped.requestErasure));
    const refused = yield* run(subject);
    const early = yield* run(db((scoped) => scoped.purgeDue));
    yield* TestClock.adjust("31 days");
    const late = yield* run(db((scoped) => scoped.purgeDue));
    const back = yield* run(subject);

    expect({
      exported,
      refused: Exit.isFailure(refused),
      purged: [early, late],
      erased: MutableRef.get(erased),
      back,
    }).toStrictEqual({
      exported: Exit.succeed({ subject: ANN }),
      refused: true,
      purged: [Exit.succeed(PURGED.early), Exit.succeed(PURGED.late)],
      erased: [ANN],
      back: Exit.succeed(ANN),
    });
  }).pipe(Effect.provide(TestClock.layer()), Effect.runPromise));

/** @hime5 plover.drizzle-d1.user-data.test.move */
const MOVE = { flow: "import", from: 0, to: 1 };

test("the step a person reached in a flow is erased with the rest of their data", () =>
  Effect.gen(function* flows() {
    const step = db((scoped) => scoped.within((scope) => flowStep(scope)(MOVE.flow)));
    yield* run(db((scoped) => scoped.within((scope) => advanceFlow(scope)(MOVE))));
    const before = yield* run(step);
    yield* run(db((scoped) => scoped.requestErasure));
    yield* TestClock.adjust("31 days");
    yield* run(db((scoped) => scoped.purgeDue));
    const after = yield* run(step);

    expect({ before, after }).toStrictEqual({
      before: Exit.succeed(MOVE.to),
      after: Exit.succeed(MOVE.from),
    });
  }).pipe(Effect.provide(TestClock.layer()), Effect.runPromise));

/** @hime5 plover.drizzle-d1.user-data.test.bob */
const BOB = "bob";

/** @hime5 plover.drizzle-d1.user-data.test.failing-for-ann */
const failingForAnn: UserDataLifecycle = {
  ...lifecycle,
  eraseData: (scope) =>
    Effect.die("ann's data cannot be erased").pipe(
      Effect.when(Effect.succeed(scope.subject === ANN)),
      Effect.andThen(lifecycle.eraseData(scope)),
    ),
};

test("a subject whose data cannot be erased does not keep the purge from erasing the others", () =>
  Effect.gen(function* others() {
    MutableRef.set(erased, []);
    const requested = db((scoped) => scoped.requestErasure);
    const asBob = Option.some(
      Principals.cases.Person.make({ user: BOB, email: "bob@example.com" }),
    );
    yield* run(requested);
    yield* runWith(lifecycle, asBob)(requested);
    yield* TestClock.adjust("31 days");
    const purged = yield* runWith(failingForAnn, SIGNED_IN)(db((scoped) => scoped.purgeDue));

    expect({ failed: Exit.isFailure(purged), erased: MutableRef.get(erased) }).toStrictEqual({
      failed: true,
      erased: [BOB],
    });
  }).pipe(Effect.provide(TestClock.layer()), Effect.runPromise));

test("a purge that would not wait a day is refused, because a running command could write after it", () =>
  Effect.gen(function* tooSoon() {
    const hasty = yield* runWith(
      { ...lifecycle, purgeAfterDays: 0 },
      SIGNED_IN,
    )(subject).pipe(Effect.sandbox, Effect.flip);

    expect(hasty.toString()).toContain("Set it to 1 or more");
  }).pipe(Effect.runPromise));

/** @hime5 plover.drizzle-d1.user-data.test.entry */
const ENTRY = {
  timestamp: "2026-12-15T00:00:00.000Z",
  traceId: "",
  actor: ANN,
  command: "notes/AddNote",
  args: { title: "x" },
  outcome: "succeeded",
} as const;

/** @hime5 plover.drizzle-d1.user-data.test.written */
const written = Effect.gen(function* write() {
  const sink = yield* AuditSink;
  yield* sink(ENTRY);
});

test("audit entries land in an append-only table", () =>
  Effect.gen(function* appendOnly() {
    yield* run(written);
    const database = yield* testD1.database;
    const deleted = yield* Effect.tryPromise({
      try: () => database.prepare("DELETE FROM plover_audit_log").run(),
      catch: () => "refused",
    }).pipe(Effect.exit);
    const rows = yield* Effect.promise(() =>
      database.prepare("SELECT actor, command, args FROM plover_audit_log").all(),
    );

    expect({ deleted: Exit.isFailure(deleted), rows: rows.results }).toStrictEqual({
      deleted: true,
      rows: [{ actor: ANN, command: "notes/AddNote", args: '{"title":"x"}' }],
    });
  }).pipe(Effect.runPromise));

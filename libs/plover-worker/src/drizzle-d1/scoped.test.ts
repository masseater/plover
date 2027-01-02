import { makeD1 } from "@r_masseater/kelvorin";
import { AuthorizedPrincipal, Principals } from "@r_masseater/plover-model/access";
import { unstacked } from "@r_masseater/plover-model/doubles";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { Context, Effect, Exit, Layer, Option } from "effect";
import { beforeEach, expect, test } from "vite-plus/test";

import { FlowOutOfOrder, advanceFlow, flowStep } from "./flow-step.ts";
import { scopedD1Layer } from "./scoped.ts";
import type { ScopedD1 } from "./scoped.ts";
import type { Within } from "./subject.ts";
import type { UserDataLifecycle } from "./user-data.ts";

/** @hime5 plover.drizzle-d1.scoped.test.test-d1 */
const testD1 = makeD1({
  migrations: new URL("../../migrations/d1/", import.meta.url).href,
  tables: ["plover_flow_steps", "plover_audit_log", "plover_erasures", "plover_deletion_receipts"],
});

beforeEach(() => Effect.runPromise(testD1.resetDatabase));

class NotesDb extends Context.Service<NotesDb, ScopedD1>()(
  "@r_masseater/plover-worker/drizzle-d1/scoped.test/NotesDb",
) {}

const asPerson =
  (user: string) =>
  <Success, Failure, Requirements>(
    effect: Effect.Effect<Success, Failure, Requirements>,
  ): Effect.Effect<Success, Failure, Requirements> => {
    const principal = Principals.cases.Person.make({ user, email: `${user}@example.com` });
    return effect.pipe(Effect.provideService(AuthorizedPrincipal, Option.some(principal)));
  };

/** @hime5 plover.drizzle-d1.scoped.test.lifecycle */
const lifecycle: UserDataLifecycle = {
  exportData: () => Effect.succeed({}),
  eraseData: () => Effect.void,
  purgeAfterDays: 30,
};

const run = <Success, Failure>(
  effect: Effect.Effect<Success, Failure, NotesDb>,
): Effect.Effect<Exit.Exit<Success, Failure>> =>
  testD1.database.pipe(
    Effect.flatMap((database) =>
      Layer.build(
        scopedD1Layer(NotesDb, { binding: database, config: {}, lifecycle, login: Option.none() }),
      ).pipe(
        Effect.flatMap((context) => Effect.provideContext(effect, context)),
        Effect.scoped,
        Effect.exit,
      ),
    ),
  );

const within = <Success, Failure>(
  use: (scope: Within) => Effect.Effect<Success, Failure>,
): Effect.Effect<Success, Failure | EffectDrizzleQueryError, NotesDb> =>
  NotesDb.pipe(Effect.flatMap((db) => db.within(use)));

/** @hime5 plover.drizzle-d1.scoped.test.ann */
const ANN = "ann";

/** @hime5 plover.drizzle-d1.scoped.test.started */
const STARTED = { flow: "signup", from: 0, to: 1 } as const;

/** @hime5 plover.drizzle-d1.scoped.test.skipped */
const SKIPPED = { flow: "signup", from: 2, to: 3 } as const;

/** @hime5 plover.drizzle-d1.scoped.test.next-step */
const NEXT_STEP = { flow: "signup", from: 1, to: 2 } as const;

/** @hime5 plover.drizzle-d1.scoped.test.subject */
const subject = within((scope) => Effect.succeed(scope.subject));

test("the database is out of reach until an access policy admitted a signed-in subject", () =>
  Effect.gen(function* outOfReach() {
    const outside = yield* run(subject);
    const inside = yield* run(subject.pipe(asPerson(ANN)));

    expect({ outside: Exit.isFailure(outside), inside }).toStrictEqual({
      outside: true,
      inside: Exit.succeed(ANN),
    });
  }).pipe(Effect.runPromise));

/** @hime5 plover.drizzle-d1.scoped.test.flow-error */
type FlowError = FlowOutOfOrder | EffectDrizzleQueryError;

/** @hime5 plover.drizzle-d1.scoped.test.signed-up */
interface SignedUp {
  readonly repeated: Exit.Exit<void, FlowError>;
  readonly skipped: Exit.Exit<void, FlowError>;
  readonly reached: number;
}

const signup = Effect.fn(function* signup(scope: Within): Effect.fn.Return<SignedUp, FlowError> {
  const advance = advanceFlow(scope);
  yield* advance(STARTED);
  const repeated = yield* Effect.exit(advance(STARTED));
  const skipped = yield* Effect.exit(advance(SKIPPED));
  yield* advance(NEXT_STEP);
  return {
    repeated: unstacked(repeated),
    skipped: unstacked(skipped),
    reached: yield* flowStep(scope)(STARTED.flow),
  };
});

test("a flow moves one step at a time, refuses a skipped or repeated step and keeps each subject apart", () =>
  Effect.gen(function* flows() {
    const ann = yield* run(within(signup).pipe(asPerson(ANN)));
    const bobStep = within((scope) => flowStep(scope)(STARTED.flow));
    const bob = yield* run(bobStep.pipe(asPerson("bob")));

    const repeated = Exit.fail(FlowOutOfOrder.make(STARTED));
    const skipped = Exit.fail(FlowOutOfOrder.make(SKIPPED));

    expect({ ann, bob }).toStrictEqual({
      ann: Exit.succeed({ repeated, skipped, reached: NEXT_STEP.to }),
      bob: Exit.succeed(STARTED.from),
    });
  }).pipe(Effect.runPromise));

const RESTARTED = { flow: STARTED.flow, from: STARTED.to, to: STARTED.from };

test("a flow taken back to its start can be started again", () =>
  Effect.gen(function* restarts() {
    const restart = (scope: Within): Effect.Effect<number, FlowError> =>
      Effect.forEach([STARTED, RESTARTED, STARTED], advanceFlow(scope), { concurrency: 1 }).pipe(
        Effect.andThen(flowStep(scope)(STARTED.flow)),
      );
    const reached = yield* run(within(restart).pipe(asPerson(ANN)));

    expect(reached).toStrictEqual(Exit.succeed(STARTED.to));
  }).pipe(Effect.runPromise));

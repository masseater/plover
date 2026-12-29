import { Principals } from "@r_masseater/plover-model/access.ts";
import { LimitExceeded } from "@r_masseater/plover-model/limit-errors.ts";
import {
  Array as Arr,
  Cause,
  Clock,
  Deferred,
  Duration,
  Effect,
  Exit,
  Fiber,
  MutableRef,
  Option,
  Schema,
  pipe,
} from "effect";
import { TestClock } from "effect/testing";
import { assert, asyncProperty, constantFrom, integer, record, scheduler } from "fast-check";
import type { Scheduler } from "fast-check";
import { afterEach, expect, test } from "vite-plus/test";

import { RepeatRefused } from "#/hide-defects/index.ts";
import { installWorkerEnv } from "#/worker-env.ts";

import { idempotent } from "./idempotency.ts";
import { SentCommand } from "./sent-command.ts";

/** @hime5 plover.idempotency.test.runs */
const RUNS = 200;

/** @hime5 plover.idempotency.test.none */
const NONE = 0;

/** @hime5 plover.idempotency.test.one */
const ONE = 1;

/** @hime5 plover.idempotency.test.fewest-callers */
const FEWEST_CALLERS = 2;

/** @hime5 plover.idempotency.test.most-callers */
const MOST_CALLERS = 4;

/** @hime5 plover.idempotency.test.patience */
const PATIENCE = Duration.seconds(ONE);

/** @hime5 plover.idempotency.test.out-of-time */
const OUT_OF_TIME = Exit.die(LimitExceeded.make({ kind: "time" }));

/** @hime5 plover.idempotency.test.digest */
const digest = crypto.subtle.digest.bind(crypto.subtle);

afterEach(() => {
  Reflect.set(crypto.subtle, "digest", digest);
  installWorkerEnv({});
});

/** @hime5 plover.idempotency.test.endings */
const ENDINGS = {
  answers: Effect.succeed("MILK"),
  dies: Effect.die("the command died"),
  refuses: Effect.die(LimitExceeded.make({ kind: "body" })),
} as const;

/** @hime5 plover.idempotency.test.world */
type World = Readonly<{ callers: number; leaving: number; ending: keyof typeof ENDINGS }>;

/** @hime5 plover.idempotency.test.worlds */
const worlds = record({
  callers: integer({ min: FEWEST_CALLERS, max: MOST_CALLERS }),
  leaving: integer({ min: NONE, max: MOST_CALLERS }),
  ending: constantFrom("answers", "dies", "refuses"),
});

/** @hime5 plover.idempotency.test.service */
const service = {
  key: "todos/AddTodo",
  args: Schema.Unknown,
  success: Schema.String,
  error: Schema.Never,
};

/** @hime5 plover.idempotency.test.sent */
const sent = MutableRef.make(NONE);

const freshKey = (): Option.Option<string> =>
  Option.some(`call ${MutableRef.incrementAndGet(sent)}`);

/** @hime5 plover.idempotency.test.caller */
interface Caller {
  readonly key: Option.Option<string>;
  readonly title: string;
  readonly user: string;
}

/** @hime5 plover.idempotency.test.call */
type Call = Effect.Effect<string>;

const callOf =
  ({ key, title, user }: Caller) =>
  (run: Call): Call => {
    const principal = Principals.cases.Person.make({ user, email: `${user}@example.com` });
    return run.pipe(
      idempotent({
        service,
        args: { title },
        patience: PATIENCE,
        principal: Option.some(principal),
      }),
      Effect.provideService(SentCommand, Option.some({ key })),
    );
  };

const milkOf = (key: Option.Option<string>): Caller => ({ key, title: "milk", user: "ann" });

const milk = (): Caller => milkOf(freshKey());

const clockOf = (sched: Scheduler): Clock.Clock => {
  const now = MutableRef.make(NONE);
  const millis = (): number => MutableRef.get(now);
  const nanos = (): bigint => Duration.toNanosUnsafe(Duration.millis(millis()));
  return {
    currentTimeMillisUnsafe: millis,
    currentTimeMillis: Effect.sync(millis),
    currentTimeNanosUnsafe: nanos,
    currentTimeNanos: Effect.sync(nanos),
    monotonicTimeNanosUnsafe: nanos,
    monotonicTimeNanos: Effect.sync(nanos),
    sleep: (duration) =>
      Effect.yieldNow.pipe(
        Effect.andThen(Effect.promise(() => sched.schedule(Promise.resolve()))),
        Effect.andThen(
          Effect.sync(() => MutableRef.update(now, (at) => at + Duration.toMillis(duration))),
        ),
      ),
  };
};

/** @hime5 plover.idempotency.test.left */
const LEFT = "left";

const shown = (exit: Exit.Exit<string>): string =>
  Exit.match(exit, {
    onSuccess: (value) => value,
    onFailure: (cause) =>
      pipe(
        Cause.squash(cause),
        Option.liftPredicate(Schema.is(LimitExceeded)),
        Option.match({ onNone: () => "defect", onSome: ({ kind }) => kind }),
      ),
  });

const shared = (
  call: Call,
  { callers, leaving }: World,
  sched: Scheduler,
): Effect.Effect<string[]> => {
  const leaves = Effect.promise(() => sched.schedule(Promise.resolve(LEFT)));
  const everyone = Arr.makeBy(callers, (nth) => {
    if (nth === leaving) {
      return call.pipe(Effect.raceFirst(leaves), Effect.exit, Effect.map(shown));
    }
    return call.pipe(Effect.exit, Effect.map(shown));
  });
  return Effect.all(everyone, { concurrency: "unbounded" });
};

const sharedKey = (sched: Scheduler, world: World): Promise<void> =>
  Effect.gen(function* callers() {
    Reflect.set(crypto.subtle, "digest", (algorithm: string, data: BufferSource) =>
      sched.schedule(digest(algorithm, data)),
    );
    const runs = MutableRef.make(NONE);
    const call = Effect.sync(() => MutableRef.increment(runs)).pipe(
      Effect.andThen(Effect.promise(() => sched.schedule(Promise.resolve()))),
      Effect.andThen(ENDINGS[world.ending]),
      callOf(milk()),
    );
    const context = yield* Effect.context();
    const everyone = shared(call, world, sched).pipe(
      Effect.flatMap((others) =>
        call.pipe(
          Effect.exit,
          Effect.map((last) => ({ others, last: shown(last) })),
        ),
      ),
      Effect.provideService(Clock.Clock, clockOf(sched)),
      Effect.runPromiseWith(context),
    );
    const { others, last } = yield* Effect.promise(() => sched.waitFor(everyone));
    const allowed = [last, "time", LEFT];
    const strange = pipe(
      others,
      Arr.filter((other) => !Arr.contains(allowed, other)),
    );

    expect({ runs: MutableRef.get(runs), strange }).toStrictEqual({ runs: ONE, strange: [] });
  }).pipe(Effect.runPromise);

test("a command sent any number of times under one key runs once, and everyone who waits gets how that run ended", () =>
  assert(asyncProperty(scheduler(), worlds, sharedKey), { numRuns: RUNS }));

/** @hime5 plover.idempotency.test.held */
type Held = Readonly<{
  runs: MutableRef.MutableRef<number>;
  begun: Deferred.Deferred<string>;
  gate: Deferred.Deferred<string>;
}>;

const heldOf = (): Effect.Effect<Held> =>
  Effect.all(
    { begun: Deferred.make<string>(), gate: Deferred.make<string>() },
    { concurrency: ONE },
  ).pipe(Effect.map((deferreds) => ({ runs: MutableRef.make(NONE), ...deferreds })));

const heldRun = ({ runs, begun, gate }: Held): Call =>
  Effect.sync(() => MutableRef.increment(runs)).pipe(
    Effect.andThen(Deferred.succeed(begun, "begun")),
    Effect.andThen(Deferred.await(gate)),
  );

const started = (call: Call, { begun }: Held): Effect.Effect<Fiber.Fiber<Exit.Exit<string>>> =>
  Effect.exit(call).pipe(Effect.forkChild, Effect.tap(Deferred.await(begun)));

const repeatedUntil = (call: Call, held: Held): Effect.Effect<Exit.Exit<string>> =>
  Effect.gen(function* repeats() {
    const again = yield* Effect.exit(call).pipe(Effect.forkChild({ startImmediately: true }));
    yield* TestClock.adjust("5 seconds");
    yield* Deferred.succeed(held.gate, "MILK");
    yield* TestClock.adjust("2 seconds");
    return yield* Fiber.join(again);
  });

test("a caller that waited too long is told so, and when it asks again it gets the answer of the run that went on", () =>
  Effect.gen(function* late() {
    const held = yield* heldOf();
    const call = heldRun(held).pipe(callOf(milk()));
    const first = yield* started(call, held);
    yield* TestClock.adjust("2 seconds");
    const early = yield* Fiber.join(first);
    const answer = yield* repeatedUntil(call, held);

    expect({ early, answer, runs: MutableRef.get(held.runs) }).toStrictEqual({
      early: OUT_OF_TIME,
      answer: Exit.succeed("MILK"),
      runs: ONE,
    });
  }).pipe(Effect.provide(TestClock.layer()), Effect.runPromise));

const leftBehind = (key: Option.Option<string>): Effect.Effect<Held> =>
  Effect.gen(function* leaves() {
    const held = yield* heldOf();
    const finished = heldRun(held).pipe(
      Effect.tap(() => Effect.sync(() => MutableRef.increment(held.runs))),
    );
    const first = yield* started(callOf(milkOf(key))(finished), held);
    yield* Fiber.interrupt(first);
    yield* Deferred.succeed(held.gate, "MILK");
    yield* TestClock.adjust("1 second");
    return held;
  });

test("a command goes on to its end when its caller leaves, with a key and without one", () =>
  Effect.gen(function* left() {
    const keyed = yield* leftBehind(freshKey());
    const unkeyed = yield* leftBehind(Option.none());

    expect({
      keyed: MutableRef.get(keyed.runs),
      unkeyed: MutableRef.get(unkeyed.runs),
    }).toStrictEqual({ keyed: 2, unkeyed: 2 });
  }).pipe(Effect.provide(TestClock.layer()), Effect.runPromise));

test("a caller whose command was lost halfway is told so instead of running it again or waiting for ever", () =>
  Effect.gen(function* lost() {
    const held = yield* heldOf();
    const call = heldRun(held).pipe(Effect.uninterruptible, callOf(milk()));
    yield* started(call, held);
    yield* TestClock.adjust("20 seconds");
    const again = yield* Effect.exit(call).pipe(Effect.forkChild({ startImmediately: true }));
    yield* TestClock.adjust("1 minute");
    const exit = yield* Fiber.join(again);

    expect({ exit, runs: MutableRef.get(held.runs) }).toStrictEqual({
      exit: OUT_OF_TIME,
      runs: ONE,
    });
  }).pipe(Effect.provide(TestClock.layer()), Effect.runPromise));

test("a key belongs to one person and one set of arguments", () =>
  Effect.gen(function* owned() {
    const key = freshKey();
    const answer = (caller: Partial<Caller>, title: string): Effect.Effect<Exit.Exit<string>> =>
      Effect.succeed(title).pipe(callOf({ ...milkOf(key), ...caller }), Effect.exit);
    const mine = yield* answer({}, "MILK");
    const changed = yield* answer({ title: "eggs" }, "EGGS");
    const theirs = yield* answer({ user: "bob" }, "BOB'S MILK");

    expect({ mine, changed, theirs }).toStrictEqual({
      mine: Exit.succeed("MILK"),
      changed: Exit.die(RepeatRefused.make({ reason: "mismatch" })),
      theirs: Exit.succeed("BOB'S MILK"),
    });
  }).pipe(Effect.runPromise));

const unreachable = (): Promise<never> => Promise.reject(new Error("D1 is out of reach"));

const unread = (): Readonly<{ bind: () => string }> => ({ bind: () => "a statement" });

test("a command does not run when it cannot be marked", () =>
  Effect.gen(function* unmarked() {
    installWorkerEnv({ PLOVER_STATE: { batch: unreachable, prepare: unread } });
    const runs = MutableRef.make(NONE);
    const call = Effect.sync(() => MutableRef.incrementAndGet(runs)).pipe(
      Effect.as("MILK"),
      callOf(milk()),
    );
    const exit = yield* Effect.exit(call);

    expect({ exit, runs: MutableRef.get(runs) }).toStrictEqual({
      exit: Exit.die(RepeatRefused.make({ reason: "unmarked" })),
      runs: NONE,
    });
  }).pipe(Effect.runPromise));

import { LimitExceeded } from "@r_masseater/plover-model/limit-errors.ts";
import {
  Array as Arr,
  Clock,
  Deferred,
  Duration,
  Effect,
  Exit,
  Fiber,
  MutableRef,
  Option,
} from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";
import { TestClock } from "effect/testing";
import {
  assert,
  asyncProperty,
  boolean,
  constant,
  constantFrom,
  integer,
  record,
  scheduler,
} from "fast-check";
import type { Scheduler } from "fast-check";
import { afterEach, expect, test } from "vite-plus/test";

import { idempotent } from "./idempotency.ts";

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

/** @hime5 plover.idempotency.test.ok */
const OK = 200;

/** @hime5 plover.idempotency.test.no-content */
const NO_CONTENT = 204;

/** @hime5 plover.idempotency.test.unauthenticated */
const UNAUTHENTICATED = 401;

/** @hime5 plover.idempotency.test.forbidden */
const FORBIDDEN = 403;

/** @hime5 plover.idempotency.test.conflict */
const CONFLICT = 409;

/** @hime5 plover.idempotency.test.rejected */
const REJECTED = 422;

/** @hime5 plover.idempotency.test.too-many */
const TOO_MANY = 429;

/** @hime5 plover.idempotency.test.defect */
const DEFECT = 500;

/** @hime5 plover.idempotency.test.out-of-time */
const OUT_OF_TIME = 504;

/** @hime5 plover.idempotency.test.died */
const DIED = 0;

/** @hime5 plover.idempotency.test.finals */
const FINALS = [OK, NO_CONTENT, CONFLICT, REJECTED, OUT_OF_TIME] as const;

/** @hime5 plover.idempotency.test.refusals */
const REFUSALS = [DIED, UNAUTHENTICATED, FORBIDDEN, TOO_MANY, DEFECT] as const;

/** @hime5 plover.idempotency.test.past-keep */
const PAST_KEEP = Duration.hours(ONE);

/** @hime5 plover.idempotency.test.past-cap */
const PAST_CAP = 10_001;

/** @hime5 plover.idempotency.test.patience */
const PATIENCE = Duration.seconds(ONE);

/** @hime5 plover.idempotency.test.digest */
const digest = crypto.subtle.digest.bind(crypto.subtle);

afterEach(() => {
  Reflect.deleteProperty(globalThis, "caches");
  Reflect.set(crypto.subtle, "digest", digest);
});

/** @hime5 plover.idempotency.test.world */
type World = Readonly<{
  callers: number;
  failing: number;
  refusal: (typeof REFUSALS)[number];
  final: (typeof FINALS)[number];
  cached: boolean;
  slow: boolean;
}>;

/** @hime5 plover.idempotency.test.worlds */
const worlds = integer({ min: FEWEST_CALLERS, max: MOST_CALLERS }).chain((callers) =>
  record({
    callers: constant(callers),
    failing: integer({ min: NONE, max: callers - ONE }),
    refusal: constantFrom(...REFUSALS),
    final: constantFrom(...FINALS),
    cached: boolean(),
    slow: boolean(),
  }),
);

const scheduledCaches = (sched: Scheduler): void => {
  const stored = new Map<string, string>();
  const cache = {
    match: (url: string): Promise<Response | undefined> =>
      Effect.promise(() => sched.schedule(Promise.resolve(url))).pipe(
        Effect.map(() =>
          Option.fromNullishOr(stored.get(url)).pipe(
            Option.map((body) => new Response(body)),
            Option.getOrUndefined,
          ),
        ),
        Effect.runPromise,
      ),
    put: (url: string, response: Response): Promise<void> =>
      Effect.promise(() => response.text()).pipe(
        Effect.flatMap((body) => Effect.sync(() => stored.set(url, body))),
        Effect.asVoid,
        Effect.runPromise,
      ),
  };
  Reflect.set(globalThis, "caches", { open: () => Promise.resolve(cache) });
};

const scheduled = (sched: Scheduler, { cached }: World): void => {
  Reflect.deleteProperty(globalThis, "caches");
  if (cached) {
    scheduledCaches(sched);
  }
  Reflect.set(crypto.subtle, "digest", (algorithm: string, data: BufferSource) =>
    sched.schedule(digest(algorithm, data)),
  );
};

/** @hime5 plover.idempotency.test.sent */
const sent = MutableRef.make(NONE);

const requestOf = (key: string): HttpServerRequest.HttpServerRequest =>
  HttpServerRequest.fromWeb(
    new Request("http://app.example/_api/add", {
      method: "POST",
      headers: { host: "app.example", "idempotency-key": key },
    }),
  );

/** @hime5 plover.idempotency.test.tally */
type Tally = Readonly<{
  runs: MutableRef.MutableRef<number>;
  active: MutableRef.MutableRef<number>;
  most: MutableRef.MutableRef<number>;
}>;

const tallied = (): Tally => ({
  runs: MutableRef.make(NONE),
  active: MutableRef.make(NONE),
  most: MutableRef.make(NONE),
});

const started = (tally: Tally): number => {
  const active = MutableRef.incrementAndGet(tally.active);
  MutableRef.set(tally.most, Math.max(MutableRef.get(tally.most), active));
  return MutableRef.incrementAndGet(tally.runs);
};

/** @hime5 plover.idempotency.test.running */
type Running = Readonly<{
  sched: Scheduler;
  now: MutableRef.MutableRef<number>;
  tally: Tally;
  world: World;
}>;

const passed = (
  now: MutableRef.MutableRef<number>,
  duration: Duration.Duration,
): Effect.Effect<void> =>
  Effect.sync(() => MutableRef.update(now, (millis) => millis + Duration.toMillis(duration))).pipe(
    Effect.asVoid,
  );

const clockOf = (sched: Scheduler, now: MutableRef.MutableRef<number>): Clock.Clock => {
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
        Effect.andThen(passed(now, duration)),
      ),
  };
};

const elapsed = ({ now, world }: Running): Effect.Effect<void> => {
  if (world.slow) {
    return passed(now, PAST_KEEP);
  }
  return Effect.void;
};

const answerOf = (
  { tally, world }: Running,
  nth: number,
): Effect.Effect<HttpServerResponse.HttpServerResponse> => {
  MutableRef.decrement(tally.active);
  if (nth > world.failing) {
    return Effect.succeed(HttpServerResponse.empty({ status: world.final }));
  }
  if (world.refusal === DIED) {
    return Effect.die("the command died");
  }
  return Effect.succeed(HttpServerResponse.empty({ status: world.refusal }));
};

const commandOf = (running: Running): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
  Effect.sync(() => started(running.tally)).pipe(
    Effect.tap(() => elapsed(running)),
    Effect.flatMap((nth) => Effect.promise(() => running.sched.schedule(Promise.resolve(nth)))),
    Effect.flatMap((nth) => answerOf(running, nth)),
  );

const sharedKey = (sched: Scheduler, world: World): Promise<void> =>
  Effect.gen(function* callers() {
    scheduled(sched, world);
    const now = MutableRef.make(NONE);
    const tally = tallied();
    const key = String(MutableRef.incrementAndGet(sent));
    const call = idempotent(requestOf(key), "add", "{}")(commandOf({ sched, now, tally, world }));
    const context = yield* Effect.context();
    const calls = Effect.forEach(Arr.range(ONE, world.callers), () => Effect.exit(call), {
      concurrency: "unbounded",
    }).pipe(
      Effect.provideService(Clock.Clock, clockOf(sched, now)),
      Effect.runPromiseWith(context),
    );
    yield* Effect.promise(() => sched.waitFor(calls));

    expect({ runs: MutableRef.get(tally.runs), most: MutableRef.get(tally.most) }).toStrictEqual({
      runs: world.failing + ONE,
      most: ONE,
    });
  }).pipe(Effect.scoped, Effect.runPromise);

test("callers that share a key run the command one at a time, again only after it was refused or died, and once it has answered never more, however long it runs", () =>
  assert(asyncProperty(scheduler(), worlds, sharedKey), { numRuns: RUNS }));

/** @hime5 plover.idempotency.test.answered */
const answered = Effect.sync(() => HttpServerResponse.empty({ status: OK }));

const crowded = (clock: TestClock.TestClock): Effect.Effect<void> =>
  Effect.forEach(
    Arr.range(ONE, PAST_CAP),
    (nth) =>
      answered.pipe(
        idempotent(requestOf(`crowd ${nth}`), "add", "{}"),
        Effect.provideService(Clock.Clock, clock),
      ),
    { concurrency: ONE, discard: true },
  );

/** @hime5 plover.idempotency.test.held */
type Held = Readonly<{
  runs: MutableRef.MutableRef<number>;
  begun: Deferred.Deferred<boolean>;
  gate: Deferred.Deferred<boolean>;
}>;

const heldRun = ({
  runs,
  begun,
  gate,
}: Held): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
  Effect.sync(() => MutableRef.incrementAndGet(runs)).pipe(
    Effect.andThen(Deferred.succeed(begun, true)),
    Effect.andThen(Deferred.await(gate)),
    Effect.andThen(answered),
  );

const heldOf = (): Effect.Effect<Held> =>
  Effect.all(
    { begun: Deferred.make<boolean>(), gate: Deferred.make<boolean>() },
    { concurrency: ONE },
  ).pipe(Effect.map((deferreds) => ({ runs: MutableRef.make(NONE), ...deferreds })));

const keyed = (
  run: Effect.Effect<HttpServerResponse.HttpServerResponse>,
  clock: TestClock.TestClock,
): Effect.Effect<HttpServerResponse.HttpServerResponse> => {
  const request = requestOf(String(MutableRef.incrementAndGet(sent)));
  return run.pipe(idempotent(request, "add", "{}"), Effect.provideService(Clock.Clock, clock));
};

const latecomer = (
  call: Effect.Effect<HttpServerResponse.HttpServerResponse>,
  clock: TestClock.TestClock,
): Effect.Effect<Fiber.Fiber<Option.Option<HttpServerResponse.HttpServerResponse>>> =>
  call.pipe(
    Effect.timeoutOption(PATIENCE),
    Effect.forkChild,
    Effect.tap(() => clock.adjust(PATIENCE)),
  );

test("a call that is still running keeps its key while other keys push the slots past their cap", () =>
  Effect.gen(function* overCap() {
    const clock = yield* TestClock.make();
    const held = yield* heldOf();
    const call = keyed(heldRun(held), clock);
    const first = yield* Effect.forkChild(call);
    yield* Deferred.await(held.begun).pipe(
      Effect.andThen(clock.adjust(PAST_KEEP)),
      Effect.andThen(crowded(clock)),
    );
    const second = yield* latecomer(call, clock);
    yield* Deferred.succeed(held.gate, true).pipe(
      Effect.andThen(Fiber.join(first)),
      Effect.andThen(Fiber.join(second)),
    );

    expect(MutableRef.get(held.runs)).toBe(ONE);
  }).pipe(Effect.scoped, Effect.runPromise));

const passing =
  (clock: TestClock.TestClock) =>
  <Value>(call: Effect.Effect<Value>): Effect.Effect<Value> =>
    clock
      .adjust(PATIENCE)
      .pipe(Effect.andThen(Effect.yieldNow), Effect.forever, (time) =>
        Effect.raceFirst(call, time),
      );

test("a command goes on when its caller leaves, and the next caller gets its answer", () =>
  Effect.gen(function* left() {
    const clock = yield* TestClock.make();
    const held = yield* heldOf();
    const call = keyed(heldRun(held), clock);
    const first = yield* Effect.forkChild(call);
    yield* Deferred.await(held.begun).pipe(Effect.andThen(Fiber.interrupt(first)));
    const second = yield* call.pipe(passing(clock), Effect.forkChild);
    yield* Deferred.succeed(held.gate, true);
    const answer = yield* Fiber.join(second);

    expect(answer.headers["idempotent-replayed"]).toBe("true");
    expect(MutableRef.get(held.runs)).toBe(ONE);
  }).pipe(Effect.scoped, Effect.runPromise));

test("a caller that waits too long for a command that goes on is told so instead of waiting for ever", () =>
  Effect.gen(function* stuck() {
    const clock = yield* TestClock.make();
    const held = yield* heldOf();
    const call = keyed(heldRun(held), clock);
    yield* Effect.forkChild(call);
    yield* Deferred.await(held.begun);
    const exit = yield* call.pipe(Effect.exit, passing(clock));

    expect(exit).toStrictEqual(Exit.die(LimitExceeded.make({ kind: "time" })));
  }).pipe(Effect.scoped, Effect.runPromise));

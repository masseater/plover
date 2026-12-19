import { Array as Arr, Clock, Duration, Effect, MutableRef, Option } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";
import { TestClock } from "effect/testing";
import { assert, asyncProperty, boolean, constant, integer, record, scheduler } from "fast-check";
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

/** @hime5 plover.idempotency.test.server-error */
const SERVER_ERROR = 500;

/** @hime5 plover.idempotency.test.past-keep */
const PAST_KEEP = Duration.hours(ONE);

/** @hime5 plover.idempotency.test.digest */
const digest = crypto.subtle.digest.bind(crypto.subtle);

afterEach(() => {
  Reflect.deleteProperty(globalThis, "caches");
  Reflect.set(crypto.subtle, "digest", digest);
});

/** @hime5 plover.idempotency.test.world */
type World = Readonly<{ callers: number; failing: number; cached: boolean; slow: boolean }>;

/** @hime5 plover.idempotency.test.worlds */
const worlds = integer({ min: FEWEST_CALLERS, max: MOST_CALLERS }).chain((callers) =>
  record({
    callers: constant(callers),
    failing: integer({ min: NONE, max: callers - ONE }),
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
  clock: TestClock.TestClock;
  tally: Tally;
  world: World;
}>;

const elapsed = ({ clock, world }: Running): Effect.Effect<void> => {
  if (world.slow) {
    return clock.adjust(PAST_KEEP);
  }
  return Effect.void;
};

const answerOf = (
  { tally, world }: Running,
  nth: number,
): HttpServerResponse.HttpServerResponse => {
  MutableRef.decrement(tally.active);
  if (nth > world.failing) {
    return HttpServerResponse.empty({ status: OK });
  }
  return HttpServerResponse.empty({ status: SERVER_ERROR });
};

const commandOf = (running: Running): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
  Effect.sync(() => started(running.tally)).pipe(
    Effect.tap(() => elapsed(running)),
    Effect.flatMap((nth) => Effect.promise(() => running.sched.schedule(Promise.resolve(nth)))),
    Effect.map((nth) => answerOf(running, nth)),
  );

const sharedKey = (sched: Scheduler, world: World): Promise<void> =>
  Effect.gen(function* callers() {
    scheduled(sched, world);
    const clock = yield* TestClock.make();
    const tally = tallied();
    const key = String(MutableRef.incrementAndGet(sent));
    const call = idempotent(requestOf(key), "add", "{}")(commandOf({ sched, clock, tally, world }));
    const context = yield* Effect.context();
    const calls = Effect.forEach(Arr.range(ONE, world.callers), () => call, {
      concurrency: "unbounded",
    }).pipe(Effect.provideService(Clock.Clock, clock), Effect.runPromiseWith(context));
    yield* Effect.promise(() => sched.waitFor(calls));

    expect({ runs: MutableRef.get(tally.runs), most: MutableRef.get(tally.most) }).toStrictEqual({
      runs: world.failing + ONE,
      most: ONE,
    });
  }).pipe(Effect.scoped, Effect.runPromise);

test("callers that share a key run the command one at a time, again only after a 5xx, and once it succeeds never more, however long it runs", () =>
  assert(asyncProperty(scheduler(), worlds, sharedKey), { numRuns: RUNS }));

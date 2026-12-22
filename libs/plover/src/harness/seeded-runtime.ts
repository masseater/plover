import { Clock, Config, DateTime, Duration, Effect, Layer, Option, Random } from "effect";
import { HttpClient, HttpClientError, HttpClientResponse } from "effect/http";
import type { HttpClientRequest } from "effect/http";

/**
 * @hime5 plover.harness.edge-instants
 * @stability experimental
 */
export const EDGE_INSTANTS = [
  "2026-03-08T06:59:59.000Z",
  "2026-03-29T00:59:59.000Z",
  "2026-12-31T14:59:59.999Z",
  "2026-12-31T23:59:59.999Z",
  "2028-02-29T14:59:59.999Z",
  "2038-01-19T03:14:07.000Z",
] as const;

/** @stability experimental */
export const edgeInstants = (): typeof EDGE_INSTANTS => EDGE_INSTANTS;

/**
 * @hime5 plover.harness.time-zones
 * @stability experimental
 */
export const TIME_ZONES = [
  "Asia/Tokyo",
  "UTC",
  "America/New_York",
  "Pacific/Kiritimati",
  "America/St_Johns",
  "Asia/Kathmandu",
] as const;

/** @stability experimental */
export const timeZones = (): typeof TIME_ZONES => TIME_ZONES;

/**
 * @hime5 plover.harness.faults
 * @stability experimental
 */
export const FAULTS = ["pass", "slow", "limited", "unavailable", "disconnected"] as const;

/** @stability experimental */
export const faults = (): typeof FAULTS => FAULTS;

/** @stability experimental */
export type Fault = (typeof FAULTS)[number];

/**
 * @hime5 plover.harness.scenario
 * @stability experimental
 */
export interface Scenario {
  readonly seed: number;
  readonly instant: (typeof EDGE_INSTANTS)[number];
  readonly timeZone: (typeof TIME_ZONES)[number];
}

/** @hime5 plover.harness.largest-seed */
const LARGEST_SEED = 2_147_483_647;

/** @hime5 plover.harness.smallest-seed */
const SMALLEST_SEED = 0;

/** @hime5 plover.harness.slow-seconds */
const SLOW_SECONDS = 2;

/** @hime5 plover.harness.slow */
const SLOW = Duration.seconds(SLOW_SECONDS);

/** @hime5 plover.harness.nanos-per-milli */
const NANOS_PER_MILLI = 1_000_000n;

/** @hime5 plover.harness.limited */
const LIMITED = 429;

/** @hime5 plover.harness.unavailable */
const UNAVAILABLE = 503;

/**
 * @hime5 plover.harness.seed-of
 * @stability experimental
 */
export const seedOf: Effect.Effect<number> = Config.Int("PLOVER_SEED").pipe(
  Config.option,
  Effect.orElseSucceed(Option.none<number>),
  Effect.flatMap(
    Option.match({
      onNone: () => Random.nextIntBetween(SMALLEST_SEED, LARGEST_SEED),
      onSome: Effect.succeed,
    }),
  ),
);

/** @stability experimental */
export const scenarioOf = (seed: number): Effect.Effect<Scenario> =>
  Effect.gen(function* scenario() {
    const instant = yield* Random.choice(EDGE_INSTANTS);
    const timeZone = yield* Random.choice(TIME_ZONES);
    return { seed, instant, timeZone };
  }).pipe(Random.withSeed(seed));

const shiftedBy = (live: Clock.Clock, offset: number): Clock.Clock => ({
  currentTimeMillisUnsafe: () => live.currentTimeMillisUnsafe() + offset,
  currentTimeMillis: live.currentTimeMillis.pipe(Effect.map((millis) => millis + offset)),
  currentTimeNanosUnsafe: () => live.currentTimeNanosUnsafe() + BigInt(offset) * NANOS_PER_MILLI,
  currentTimeNanos: live.currentTimeNanos.pipe(
    Effect.map((nanos) => nanos + BigInt(offset) * NANOS_PER_MILLI),
  ),
  monotonicTimeNanosUnsafe: () => live.monotonicTimeNanosUnsafe(),
  monotonicTimeNanos: live.monotonicTimeNanos,
  sleep: (duration) => live.sleep(duration),
});

const atInstant =
  (instant: string) =>
  <Value, Failure, Needs>(
    effect: Effect.Effect<Value, Failure, Needs>,
  ): Effect.Effect<Value, Failure, Needs> =>
    Clock.clockWith((live) =>
      Effect.provideService(
        effect,
        Clock.Clock,
        shiftedBy(live, Date.parse(instant) - live.currentTimeMillisUnsafe()),
      ),
    );

/** @stability experimental */
export const seeded =
  (scenario: Scenario) =>
  <Value, Failure, Needs>(
    effect: Effect.Effect<Value, Failure, Needs>,
  ): Effect.Effect<Value, Failure, Exclude<Needs, DateTime.CurrentTimeZone>> =>
    effect.pipe(
      atInstant(scenario.instant),
      DateTime.withCurrentZone(DateTime.zoneMakeNamedUnsafe(scenario.timeZone)),
      Random.withSeed(scenario.seed),
      Effect.onError(() =>
        Effect.logError(
          `PLOVER_SEED=${scenario.seed.toString()} reproduces this run (${scenario.instant} in ${scenario.timeZone})`,
        ),
      ),
    );

/** @hime5 plover.harness.answer */
type Answer = Effect.Effect<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError>;

const answered = (request: HttpClientRequest.HttpClientRequest, status: number): Answer =>
  Effect.succeed(
    HttpClientResponse.fromWeb(
      request,
      new Response("", { status, headers: { "retry-after": "1" } }),
    ),
  );

const cut = (request: HttpClientRequest.HttpClientRequest): Answer =>
  Effect.fail(
    new HttpClientError.HttpClientError({
      reason: new HttpClientError.TransportError({
        request,
        description: "The plover harness cut the connection",
      }),
    }),
  );

const faulted =
  (request: HttpClientRequest.HttpClientRequest, effect: Answer) =>
  (fault: Fault): Answer =>
    ({
      pass: () => effect,
      slow: () => SLOW.pipe(Effect.sleep, Effect.andThen(effect)),
      limited: () => answered(request, LIMITED),
      unavailable: () => answered(request, UNAVAILABLE),
      disconnected: () => cut(request),
    })[fault]();

/** @stability experimental */
export const faulty = (client: HttpClient.HttpClient): HttpClient.HttpClient =>
  HttpClient.transform(client, (effect, request) =>
    Random.choice(FAULTS).pipe(Effect.flatMap(faulted(request, effect))),
  );

/**
 * @hime5 plover.harness.faulty-http-client
 * @stability experimental
 */
export const faultyHttpClient: Layer.Layer<HttpClient.HttpClient, never, HttpClient.HttpClient> =
  Layer.effect(HttpClient.HttpClient)(HttpClient.HttpClient.pipe(Effect.map(faulty)));

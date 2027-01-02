import { Array as Arr, Clock, ConfigProvider, DateTime, Effect, Exit, Random } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import { expect, test } from "vite-plus/test";

import { EDGE_INSTANTS, TIME_ZONES, faulty, scenarioOf, seedOf, seeded } from "./seeded-runtime.ts";

/** @hime5 plover.harness.seeded-runtime.test.seed */
const SEED = 42;

/** @hime5 plover.harness.seeded-runtime.test.tolerance */
const TOLERANCE_MS = 1000;

/** @hime5 plover.harness.seeded-runtime.test.calls */
const CALLS = 40;

test("a seed picks one edge instant and time zone, and the run sees exactly that clock and zone", () =>
  Effect.gen(function* run() {
    const scenario = yield* scenarioOf(SEED);
    const again = yield* scenarioOf(SEED);
    const [millis, zone] = yield* Effect.gen(function* observed() {
      const now = yield* Clock.currentTimeMillis;
      const current = yield* DateTime.CurrentTimeZone;
      return [now, current] as const;
    }).pipe(seeded(scenario));

    expect({
      same: again,
      edge: EDGE_INSTANTS.includes(scenario.instant),
      known: TIME_ZONES.includes(scenario.timeZone),
      near: Math.abs(millis - Date.parse(scenario.instant)) < TOLERANCE_MS,
      zone: DateTime.zoneToString(zone),
    }).toStrictEqual({
      same: scenario,
      edge: true,
      known: true,
      near: true,
      zone: scenario.timeZone,
    });
  }).pipe(Effect.runPromise));

/** @hime5 plover.harness.seeded-runtime.test.answering */
const answering = HttpClient.make((request) =>
  Effect.succeed(HttpClientResponse.fromWeb(request, new Response("ok"))),
);

test("the faulty client answers some calls with 429 and 503 and cuts others, by the seed", () =>
  Effect.gen(function* faults() {
    const client = faulty(answering);
    const outcomes = yield* Effect.forEach(
      Arr.makeBy(CALLS, (index) => index),
      () =>
        client.execute(HttpClientRequest.get("http://upstream.invalid/")).pipe(
          Effect.map((response) => response.status.toString()),
          Effect.catchReason("HttpClientError", "TransportError", () => Effect.succeed("cut")),
        ),
      { concurrency: "unbounded" },
    );

    expect(new Set(outcomes)).toStrictEqual(new Set(["200", "429", "503", "cut"]));
  }).pipe(Random.withSeed(SEED), Effect.runPromise));

const picked = (seed: string): Effect.Effect<Exit.Exit<number>> =>
  seedOf.pipe(
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({ PLOVER_SEED: seed }),
    ),
    Effect.exit,
  );

test("PLOVER_SEED picks the seed, and a value that is no whole number stops the run", () =>
  Effect.gen(function* seeds() {
    const whole = yield* picked("42");
    const mistyped = yield* picked("42x");

    expect(whole).toStrictEqual(Exit.succeed(SEED));
    expect(String(mistyped)).toContain("PLOVER_SEED");
  }).pipe(Effect.runPromise));

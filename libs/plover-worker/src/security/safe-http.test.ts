import { Array as Arr, Cause, Effect, Exit, Layer, Option, String as Str, pipe } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { TestClock } from "effect/testing";
import { expect, test } from "vite-plus/test";

import { safeHttpClient } from "./safe-http.ts";

/** @hime5 plover.safe-http.test.hosts */
const HOSTS = [
  "example.com",
  "down.example",
  "moved.example",
  "silent.example",
  "back.example",
  "169.254.169.254",
];

/** @hime5 plover.safe-http.test.answer */
type Answer = Effect.Effect<Response>;

const answering = (answer: Answer): Layer.Layer<HttpClient.HttpClient> =>
  Layer.succeed(HttpClient.HttpClient)(
    HttpClient.make((request) =>
      answer.pipe(Effect.map((response) => HttpClientResponse.fromWeb(request, response.clone()))),
    ),
  );

const outcome = (exit: Exit.Exit<number, unknown>): string =>
  Exit.match(exit, {
    onSuccess: (status) => `${status}`,
    onFailure: (cause) =>
      pipe(
        Cause.prettyErrors(cause),
        Arr.findFirst((found) => Str.includes("plover refused the request")(found.message)),
        Option.map((found) => found.message),
        Option.getOrElse(() => "other"),
      ),
  });

const fetched = (url: string, answer: Answer): Effect.Effect<string> => {
  const client = safeHttpClient({ timeout: "20 millis", maxBytes: 8, hosts: HOSTS }).pipe(
    Layer.provide(answering(answer)),
  );
  const status = HttpClient.get(url).pipe(Effect.map((found) => found.status));
  return Layer.build(client).pipe(
    Effect.flatMap((context) => Effect.provideContext(status, context)),
    Effect.scoped,
    Effect.exit,
    Effect.map(outcome),
  );
};

/** @hime5 plover.safe-http.test.ok */
const OK = Effect.succeed(new Response("hi", { headers: { "content-length": "2" } }));

/** @hime5 plover.safe-http.test.redirect */
const REDIRECT = Effect.succeed(
  new Response("", { status: 302, headers: { location: "http://10.0.0.1/" } }),
);

/** @hime5 plover.safe-http.test.large */
const LARGE = Effect.succeed(new Response("0123456789", { headers: { "content-length": "10" } }));

test("only public https answers within the size and without a redirect get through", () =>
  Effect.gen(function* fetches() {
    const answers = {
      ok: yield* fetched("https://example.com/a", OK),
      scheme: yield* fetched("http://example.com/a", OK),
      metadata: yield* fetched("https://169.254.169.254/latest", OK),
      redirect: yield* fetched("https://example.com/a", REDIRECT),
      large: yield* fetched("https://example.com/a", LARGE),
      host: yield* fetched("https://other.example/a", OK),
    };

    expect(answers).toStrictEqual({
      ok: "200",
      scheme: "Transport: plover refused the request: scheme (GET http://example.com/a)",
      metadata:
        "Transport: plover refused the request: private (GET https://169.254.169.254/latest)",
      redirect: "Transport: plover refused the request: redirect (GET https://example.com/a)",
      large: "Transport: plover refused the request: size (GET https://example.com/a)",
      host: "Transport: plover refused the request: host (GET https://other.example/a)",
    });
  }).pipe(Effect.runPromise));

/** @hime5 plover.safe-http.test.trips-after */
const TRIPS_AFTER = 5;

/** @hime5 plover.safe-http.test.broken */
const BROKEN = Effect.succeed(new Response("", { status: 503 }));

const tripped = (host: string, answer: Answer): Effect.Effect<Record<string, unknown>> =>
  Effect.gen(function* trips() {
    const url = `https://${host}/a`;
    const failing = (): Effect.Effect<string> => fetched(url, answer);
    const failures = yield* Effect.all(Arr.makeBy(TRIPS_AFTER, failing), { concurrency: 1 });
    return { failures: Arr.dedupe(failures), next: yield* fetched(url, OK) };
  });

test("a host that keeps failing, moving or staying silent is not called again until its cooldown passes", () =>
  Effect.gen(function* everyFailure() {
    const answers = {
      down: yield* tripped("down.example", BROKEN),
      moved: yield* tripped("moved.example", REDIRECT),
      silent: yield* tripped("silent.example", Effect.never),
    };

    expect(answers).toStrictEqual({
      down: {
        failures: ["503"],
        next: "Transport: plover refused the request: open (GET https://down.example/a)",
      },
      moved: {
        failures: ["Transport: plover refused the request: redirect (GET https://moved.example/a)"],
        next: "Transport: plover refused the request: open (GET https://moved.example/a)",
      },
      silent: {
        failures: ["Transport: plover refused the request: time (GET https://silent.example/a)"],
        next: "Transport: plover refused the request: open (GET https://silent.example/a)",
      },
    });
  }).pipe(Effect.runPromise));

/** @hime5 plover.safe-http.test.crowd */
const CROWD = 4;

/** @hime5 plover.safe-http.test.back */
const BACK = "https://back.example/a";

/** @hime5 plover.safe-http.test.open */
const OPEN = "Transport: plover refused the request: open (GET https://back.example/a)";

/** @hime5 plover.safe-http.test.later */
const LATER = Effect.promise(() => Promise.resolve(new Response("hi")));

const crowdOf = (answer: Answer): Effect.Effect<readonly string[]> =>
  Effect.all(
    Arr.makeBy(CROWD, () => fetched(BACK, answer)),
    { concurrency: "unbounded" },
  );

test("after the cooldown one request tries the host, and the others wait for what it finds", () =>
  Effect.gen(function* halfOpen() {
    yield* Effect.all(
      Arr.makeBy(TRIPS_AFTER, () => fetched(BACK, BROKEN)),
      { concurrency: 1 },
    );
    yield* TestClock.adjust("31 seconds");
    const stillDown = yield* crowdOf(BROKEN);
    yield* TestClock.adjust("29 seconds");
    const cooling = yield* fetched(BACK, OK);
    yield* TestClock.adjust("2 seconds");
    const recovered = yield* crowdOf(LATER);
    const closed = yield* fetched(BACK, OK);

    expect({ stillDown, cooling, recovered, closed }).toStrictEqual({
      stillDown: ["503", OPEN, OPEN, OPEN],
      cooling: OPEN,
      recovered: ["200", OPEN, OPEN, OPEN],
      closed: "200",
    });
  }).pipe(Effect.provide(TestClock.layer()), Effect.runPromise));

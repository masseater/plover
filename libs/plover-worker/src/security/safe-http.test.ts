import { Array as Arr, Cause, Effect, Exit, Layer, Option, String as Str, pipe } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import type { HttpClientError } from "effect/http";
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
      answer.pipe(Effect.map((response) => HttpClientResponse.fromWeb(request, response))),
    ),
  );

const outcome = (exit: Exit.Exit<number | string, unknown>): string =>
  Exit.match(exit, {
    onSuccess: (status) => `${status}`,
    onFailure: (cause) =>
      pipe(
        Cause.prettyErrors(cause),
        Arr.findFirst((found) => Str.includes("plover ")(found.message)),
        Option.map((found) => found.message),
        Option.getOrElse(() => "other"),
      ),
  });

const askedFor = (
  read: Effect.Effect<number | string, HttpClientError.HttpClientError, HttpClient.HttpClient>,
  answer: Answer,
): Effect.Effect<string> => {
  const client = safeHttpClient({ timeout: "20 millis", maxBytes: 8, hosts: HOSTS }).pipe(
    Layer.provide(answering(answer)),
  );
  return Layer.build(client).pipe(
    Effect.flatMap((context) => Effect.provideContext(read, context)),
    Effect.scoped,
    Effect.exit,
    Effect.map(outcome),
  );
};

const fetched = (url: string, answer: Answer): Effect.Effect<string> =>
  askedFor(HttpClient.get(url).pipe(Effect.map((found) => found.status)), answer);

const bodyOf = (url: string, answer: Answer): Effect.Effect<string> =>
  askedFor(HttpClient.get(url).pipe(Effect.flatMap((found) => found.text)), answer);

/** @hime5 plover.safe-http.test.ok */
const OK = Effect.sync(() => new Response("hi", { headers: { "content-length": "2" } }));

/** @hime5 plover.safe-http.test.redirect */
const REDIRECT = Effect.sync(
  () => new Response("", { status: 302, headers: { location: "http://10.0.0.1/" } }),
);

/** @hime5 plover.safe-http.test.large */
const LARGE = Effect.sync(
  () => new Response("0123456789", { headers: { "content-length": "10" } }),
);

/** @hime5 plover.safe-http.test.half-too-much */
const HALF_TOO_MUCH = 6;

/** @hime5 plover.safe-http.test.undeclared */
const UNDECLARED = Effect.sync(
  () =>
    new Response(
      new ReadableStream({
        start: (controller): void => {
          controller.enqueue(new Uint8Array(HALF_TOO_MUCH));
          controller.enqueue(new Uint8Array(HALF_TOO_MUCH));
        },
      }),
    ),
);

/** @hime5 plover.safe-http.test.stalled */
const STALLED = Effect.sync(() => new Response(new ReadableStream()));

/** @hime5 plover.safe-http.test.empty-response */
const EMPTY_RESPONSE = Effect.sync(() => new Response());

test("an answer that is too large without saying so, or stops in the middle, is refused while it is read", () =>
  Effect.gen(function* reads() {
    const answers = {
      undeclared: yield* fetched("https://example.com/a", UNDECLARED),
      stalled: yield* fetched("https://example.com/a", STALLED),
      empty: yield* fetched("https://example.com/a", EMPTY_RESPONSE),
      read: yield* bodyOf("https://example.com/a", OK),
    };

    expect(answers).toStrictEqual({
      undeclared: "Transport: plover refused the request: size (GET https://example.com/a)",
      stalled: "Transport: plover refused the request: time (GET https://example.com/a)",
      empty: "200",
      read: "hi",
    });
  }).pipe(Effect.runPromise));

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

/** @hime5 plover.safe-http.test.not-modified */
const NOT_MODIFIED = Effect.sync(
  () => new Response(Option.getOrNull(Option.none()), { status: 304 }),
);

test("an answer without a new body gets through, and a text that is not an absolute URL is a typed failure", () =>
  Effect.gen(function* fetches() {
    expect({
      unchanged: yield* fetched("https://example.com/a", NOT_MODIFIED),
      malformed: yield* fetched("example.com/a", OK),
    }).toStrictEqual({
      unchanged: "304",
      malformed: "InvalidUrl: plover sends requests only to an absolute URL (GET example.com/a)",
    });
  }).pipe(Effect.runPromise));

/** @hime5 plover.safe-http.test.trips-after */
const TRIPS_AFTER = 5;

/** @hime5 plover.safe-http.test.broken */
const BROKEN = Effect.sync(() => new Response("", { status: 503 }));

const tripped = Effect.fn(function* tripped(
  host: string,
  answer: Answer,
): Effect.fn.Return<Record<string, unknown>> {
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

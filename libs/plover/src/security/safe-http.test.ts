import {
  Array as Arr,
  Cause,
  Effect,
  Exit,
  Layer,
  Option,
  Predicate,
  String as Str,
  pipe,
} from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { expect, test } from "vite-plus/test";

import { isPrivateHost, safeHttpClient } from "./safe-http.ts";

/** @hime5 plover.safe-http.test.private-hosts */
const PRIVATE_HOSTS = [
  "localhost",
  "app.localhost",
  "127.0.0.1",
  "10.1.2.3",
  "172.20.0.1",
  "192.168.1.1",
  "169.254.169.254",
  "metadata.google.internal",
  "[::1]",
  "[fd00::1]",
  "[::ffff:127.0.0.1]",
];

test("loopback, private, link-local and metadata hosts are private, public ones are not", () => {
  const leaked = pipe(PRIVATE_HOSTS, Arr.filter(Predicate.not(isPrivateHost)));
  const publicHosts = pipe(["example.com", "172.32.0.1"], Arr.filter(isPrivateHost));

  expect({ leaked, publicHosts }).toStrictEqual({ leaked: [], publicHosts: [] });
});

/** @hime5 plover.safe-http.test.hosts */
const HOSTS = ["example.com", "down.example", "169.254.169.254"];

const answering = (response: Response): Layer.Layer<HttpClient.HttpClient> =>
  Layer.succeed(HttpClient.HttpClient)(
    HttpClient.make((request) =>
      Effect.sync(() => HttpClientResponse.fromWeb(request, response.clone())),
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

const fetched = (url: string, response: Response): Effect.Effect<string> => {
  const client = safeHttpClient({ timeout: "1 second", maxBytes: 8, hosts: HOSTS }).pipe(
    Layer.provide(answering(response)),
  );
  const status = HttpClient.get(url).pipe(Effect.map((answer) => answer.status));
  return Layer.build(client).pipe(
    Effect.flatMap((context) => Effect.provideContext(status, context)),
    Effect.scoped,
    Effect.exit,
    Effect.map(outcome),
  );
};

/** @hime5 plover.safe-http.test.ok */
const OK = new Response("hi", { headers: { "content-length": "2" } });

/** @hime5 plover.safe-http.test.redirect */
const REDIRECT = new Response("", {
  status: 302,
  headers: { location: "http://10.0.0.1/" },
});

/** @hime5 plover.safe-http.test.large */
const LARGE = new Response("0123456789", { headers: { "content-length": "10" } });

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

test("a host that keeps failing is not called again until its cooldown passes", () =>
  Effect.gen(function* tripped() {
    const failing = (): Effect.Effect<string> =>
      fetched("https://down.example/a", new Response("", { status: 503 }));
    const failures = yield* Effect.all(Arr.makeBy(TRIPS_AFTER, failing), { concurrency: 1 });
    const refused = yield* fetched("https://down.example/a", OK);

    expect({ failures: Arr.dedupe(failures), refused }).toStrictEqual({
      failures: ["503"],
      refused: "Transport: plover refused the request: open (GET https://down.example/a)",
    });
  }).pipe(Effect.runPromise));

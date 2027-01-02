import { layerTest } from "@effect/platform-node/NodeHttpServer";
import type { Remote } from "@r_masseater/plover-model/app-definition";
import {
  Add,
  Catalog,
  Feed,
  Fire,
  Greeter,
  Greeting,
  LAST_PAGE,
  LIVE,
  Live,
  Probe,
  REJECTION,
  SECRET,
  fired,
  implementations,
} from "@r_masseater/plover-model/doubles";
import { remoteLayerAt } from "@r_masseater/plover-render/browser-remote";
import { Array as Arr, Effect, Layer, Option, Stream, String as Str, pipe } from "effect";
import { HttpRouter, HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http";
import { expect, test } from "vite-plus/test";

import { services } from "#/remotes/index.ts";
import { restLayer } from "#/serve-rest/index.ts";

import { rpcLayer } from "./rpc-layer.ts";

/** @hime5 plover.browser-client.test.opening-page */
const OPENING_PAGE = 1;

/** @hime5 plover.browser-client.test.following-page */
const FOLLOWING_PAGE = 2;

/** @hime5 plover.browser-client.test.failed */
interface Failed {
  readonly error: unknown;
}

/** @hime5 plover.browser-client.test.greeter */
const greeter = Layer.succeed(Greeter)({ name: "test" });

/** @hime5 plover.browser-client.test.implemented */
const implemented = implementations.pipe(Layer.provide(greeter));

/** @hime5 plover.browser-client.test.requests */
const requests: string[] = [];

/** @hime5 plover.browser-client.test.recorded */
const recorded = HttpRouter.middleware(
  (effect) =>
    HttpServerRequest.HttpServerRequest.pipe(
      Effect.tap((request) => Effect.sync(() => requests.push(`${request.method} ${request.url}`))),
      Effect.andThen(effect),
    ),
  { global: true },
);

/** @hime5 plover.browser-client.test.unavailable */
const UNAVAILABLE = 503;

/** @hime5 plover.browser-client.test.flaky */
const FLAKY = "flaky";

/** @hime5 plover.browser-client.test.refused */
const refused: string[] = [];

/** @hime5 plover.browser-client.test.flaky-middleware */
const flaky = HttpRouter.middleware(
  (effect) =>
    HttpServerRequest.HttpServerRequest.pipe(
      Effect.flatMap((request) => {
        if (Str.includes(FLAKY)(request.url) && Arr.isReadonlyArrayEmpty(refused)) {
          refused.push(request.url);
          return Effect.succeed(HttpServerResponse.empty({ status: UNAVAILABLE }));
        }
        return effect;
      }),
    ),
  { global: true },
);

/** @hime5 plover.browser-client.test.worker */
const worker = Layer.mergeAll(restLayer, rpcLayer, flaky, recorded);

/** @hime5 plover.browser-client.test.served */
const served = HttpRouter.serve(worker).pipe(Layer.provide(implemented));

/** @hime5 plover.browser-client.test.remote */
const remote = Layer.unwrap(
  HttpServer.addressFormattedWith((origin) => Effect.succeed(remoteLayerAt(origin))),
);

/** @hime5 plover.browser-client.test.environment */
const environment = Layer.mergeAll(remote, served).pipe(Layer.provideMerge(layerTest));

const failedWith = (error: unknown): Failed => ({ error });

const collected = <Value, Failure>(
  result: Effect.Effect<Value, Failure> | Stream.Stream<Value, Failure>,
): Effect.Effect<unknown, Failed> => {
  if (Stream.isStream(result)) {
    return Stream.runCollect(result).pipe(Effect.mapError(failedWith));
  }
  return result.pipe(Effect.mapError(failedWith));
};

const called = (
  { key }: Readonly<{ key: string }>,
  args: unknown,
  cursor: Option.Option<unknown> = Option.none(),
): Effect.Effect<unknown, Failed, Remote> =>
  pipe(
    Arr.findFirst(services, (service) => service.key === key),
    Effect.fromOption,
    Effect.orDie,
    Effect.flatten,
    Effect.flatMap((run) => collected(run(args, cursor))),
  );

test("a query, an infinite query and a stream called in the browser answer with the Worker's values", () =>
  Effect.gen(function* queries() {
    const shelf = yield* called(Catalog, { shelf: "a" });
    const first = yield* called(Feed, { room: "r" });
    const last = yield* called(Feed, { room: "r" }, Option.some(LAST_PAGE));
    const streamed = yield* called(Live, {});

    expect({ shelf, first, last, streamed }).toStrictEqual({
      shelf: ["a-1", "a-2"],
      first: { items: [OPENING_PAGE], next: FOLLOWING_PAGE },
      last: { items: [LAST_PAGE] },
      streamed: LIVE,
    });
  }).pipe(Effect.scoped, Effect.provide(environment), Effect.runPromise));

/** @hime5 plover.browser-client.test.long-text */
const LONG_TEXT = 20_000;

test("a query whose arguments do not fit a URL is sent in a POST body, with its cursor", () =>
  Effect.gen(function* oversized() {
    const room = pipe("あ", Str.repeat(LONG_TEXT));
    const sent = requests.length;
    const shelf = yield* called(Catalog, { shelf: room });
    const last = yield* called(Feed, { room }, Option.some(LAST_PAGE));

    expect({ shelf, last, requests: requests.slice(sent) }).toStrictEqual({
      shelf: [`${room}-1`, `${room}-2`],
      last: { items: [LAST_PAGE] },
      requests: ["POST /_api/Catalog", "POST /_api/Feed"],
    });
  }).pipe(Effect.scoped, Effect.provide(environment), Effect.runPromise));

test("a command called in the browser returns its message, and a message-free command only runs", () =>
  Effect.gen(function* commands() {
    const added = yield* called(Add, { title: "milk" });
    yield* called(Fire, { title: "from the browser" });

    expect({ added, fired: fired.includes("from the browser") }).toStrictEqual({
      added: "MILK",
      fired: true,
    });
  }).pipe(Effect.scoped, Effect.provide(environment), Effect.runPromise));

test("a typed failure reaches the browser as the same error, and a defect arrives without its details", () =>
  Effect.gen(function* failing() {
    const rejected = yield* called(Probe, { mode: "fail" }).pipe(
      Effect.as("answered"),
      Effect.flip,
    );
    const defect = yield* called(Probe, { mode: "die" }).pipe(Effect.as("answered"), Effect.exit);

    expect(rejected.error).toBe(REJECTION);
    expect(String(defect)).toContain("Internal server error");
    expect(String(defect)).not.toContain(SECRET);
  }).pipe(Effect.scoped, Effect.provide(environment), Effect.runPromise));

test("a command answers the queries it invalidates in the same request, so their refetch sends nothing", () =>
  Effect.gen(function* singleFlight() {
    const sent = requests.length;
    yield* called(Add, { title: "b" });
    const greeting = yield* called(Greeting, {});
    const shelf = yield* called(Catalog, { shelf: "b" });

    expect({ greeting, shelf }).toStrictEqual({ greeting: "hello test", shelf: ["b-1", "b-2"] });
    expect(requests.slice(sent)).toStrictEqual(["POST /_api/Add"]);
  }).pipe(Effect.scoped, Effect.provide(environment), Effect.runPromise));

test("a refreshed answer is used once, and the next fetch of the query goes to the Worker", () =>
  Effect.gen(function* once() {
    yield* called(Add, { title: "c" });
    yield* called(Greeting, {});
    const sent = requests.length;
    yield* called(Greeting, {});

    expect(requests.slice(sent)).toStrictEqual(["GET /_api/Greeting?args=%7B%7D"]);
  }).pipe(Effect.scoped, Effect.provide(environment), Effect.runPromise));

test("a query the Worker could not answer for a moment is sent again", () =>
  Effect.gen(function* retried() {
    const sent = requests.length;
    const shelf = yield* called(Catalog, { shelf: FLAKY });

    expect(shelf).toStrictEqual([`${FLAKY}-1`, `${FLAKY}-2`]);
    expect({ refused, served: requests.slice(sent) }).toStrictEqual({
      refused: [expect.stringContaining(FLAKY)],
      served: [expect.stringContaining(FLAKY)],
    });
  }).pipe(Effect.scoped, Effect.provide(environment), Effect.runPromise));

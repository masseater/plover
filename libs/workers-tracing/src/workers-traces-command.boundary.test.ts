import { layerTest } from "@effect/platform-node/NodeHttpServer";
import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import {
  Array as Arr,
  Cause,
  ConfigProvider,
  Duration,
  Effect,
  Exit,
  Layer,
  Option,
  Ref,
  Schema,
  pipe,
} from "effect";
import { Command } from "effect/cli";
import { FetchHttpClient, HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http";
import { TestClock, TestConsole } from "effect/testing";
import { expect, test } from "vite-plus/test";

import { TRACE_VERIFY_HEADER } from "#/span/index.ts";

import { command } from "./workers-traces-command.ts";

/** @hime5 workers-tracing.test.command-boundary.services */
const services = Layer.mergeAll(layerTest, nodeServices, TestConsole.layer, FetchHttpClient.layer);

/** @hime5 workers-tracing.test.command-boundary.sent-at */
const SENT_AT = 1_794_277_886_000;

/** @hime5 workers-tracing.test.command-boundary.fallback-port */
const FALLBACK_PORT = 0;

const portOf = (address: object): number => {
  if ("port" in address && typeof address.port === "number") {
    return address.port;
  }
  return FALLBACK_PORT;
};

/** @hime5 workers-tracing.test.command-boundary.forbidden */
const FORBIDDEN = 403;

/** @hime5 workers-tracing.test.command-boundary.denied-body */
const DENIED_BODY = { success: false, errors: [{ message: "Forbidden" }] };

/** @hime5 workers-tracing.test.command-boundary.ok */
const OK = 200;

/** @hime5 workers-tracing.test.command-boundary.recorded-body */
const RECORDED_BODY = {
  success: true,
  errors: [],
  messages: [],
  result: {
    run: {
      id: "run",
      query: { id: "workers-traces", parameters: { datasets: ["otel"] } },
      accountId: "account",
      timeframe: { from: SENT_AT, to: SENT_AT },
      userId: "account",
      status: "COMPLETED",
      granularity: 5000,
      dry: false,
    },
    statistics: { elapsed: 0.04, rows_read: 1, bytes_read: 1 },
    events: {
      count: 1,
      events: [
        {
          $metadata: {
            id: "event",
            traceId: "trace-recorded-1",
            spanId: "span-recorded-1",
            service: "portfolio",
            spanName: "GET /",
            message: "portfolio GET / 200",
            type: "span",
          },
          dataset: "otel",
          source: {
            service: { name: "portfolio" },
            url: { path: "/" },
            traceId: "trace-recorded-1",
            spanId: "span-recorded-1",
            name: "GET /",
          },
          timestamp: SENT_AT,
        },
      ],
    },
  },
};

/** @hime5 workers-tracing.test.command-boundary.run-output */
interface RunOutput {
  readonly shown: string;
  readonly failure: Option.Option<string>;
}

const outputOf = Effect.fn(function* outputOf(port: string, args: readonly string[]) {
  const settings = ConfigProvider.fromUnknown({
    CLOUDFLARE_API_BASE_URL: `http://127.0.0.1:${port}/client/v4`,
    CLOUDFLARE_API_TOKEN: "token",
    CLOUDFLARE_ACCOUNT_ID: "account",
  });
  const exit = yield* Command.runWith(command, { version: "0.0.0" })(args).pipe(
    Effect.provideService(ConfigProvider.ConfigProvider, settings),
    Effect.exit,
  );
  const lines = yield* TestConsole.logLines;
  return {
    shown: pipe(lines, Arr.map(String), Arr.join("\n")),
    failure: pipe(Exit.getCause(exit), Option.map(Cause.pretty)),
  } satisfies RunOutput;
});

const outputAgainstApi = Effect.fn(function* runAgainstApi(
  status: number,
  body: unknown,
  expected: string,
) {
  const server = yield* HttpServer.HttpServer;
  yield* server.serve(Effect.succeed(HttpServerResponse.jsonUnsafe(body, { status })));
  return yield* outputOf(String(portOf(server.address)), ["--expect", expected]);
});

test("a token that cannot read Workers Observability is named as such", () =>
  Effect.gen(function* denied() {
    const { failure } = yield* outputAgainstApi(FORBIDDEN, DENIED_BODY, "fetch");

    expect(Option.getOrThrow(failure)).toContain(
      "The Cloudflare API token cannot read Workers Observability (Forbidden); grant it Workers Observability Read",
    );
  }).pipe(Effect.scoped, Effect.provide(services), Effect.runPromise));

test("reads the spans of an otel event as the Cloudflare API returns it", () =>
  Effect.gen(function* recorded() {
    const { shown, failure } = yield* outputAgainstApi(OK, RECORDED_BODY, "GET /");

    expect(failure).toStrictEqual(Option.none());
    expect(shown).toContain("GET /");
  }).pipe(Effect.scoped, Effect.provide(services), Effect.runPromise));

/** @hime5 workers-tracing.test.command-boundary.query-parameters */
const QueryParameters = Schema.Struct({
  datasets: Schema.Array(Schema.String),
  filters: Schema.Struct({ key: Schema.String, value: Schema.String }).pipe(Schema.Array),
  needle: Schema.Struct({ value: Schema.String }).pipe(Schema.optionalKey),
});

/** @hime5 workers-tracing.test.command-boundary.query-request */
const QueryRequest = Schema.Struct({ parameters: QueryParameters });

/** @hime5 workers-tracing.test.command-boundary.received */
interface Received {
  readonly url: string;
  readonly marker: string;
}

/** @hime5 workers-tracing.test.command-boundary.trace-filter */
const TRACE_FILTER = "$metadata.traceId";

const nativeSpan = (url: string, name: string): unknown => ({
  $metadata: { traceId: "trace-native", spanId: name, service: "portfolio", message: name },
  source: { url: { full: url }, traceId: "trace-native", spanId: name, name },
});

const wideEvent = (marker: string): unknown => ({
  $metadata: { service: "portfolio" },
  source: {
    message: "wide_event",
    annotations: {
      event: "wide_event",
      service: "portfolio",
      method: "GET",
      route: "/health",
      durationMs: 12,
      hasError: false,
      verifyMarker: marker,
      traceId: "trace-wide",
      spans: [{ name: "portfolio.render", durationMs: 5, status: "ok" }],
    },
  },
});

const plainLog = (marker: string): unknown => ({
  $metadata: {
    traceId: "trace-wide",
    spanId: "log",
    service: "portfolio",
    message: "portfolio.logged",
  },
  source: { message: "portfolio.logged", marker },
});

const eventsFor = (
  { datasets, filters, needle }: typeof QueryParameters.Type,
  { url, marker }: Received,
): readonly unknown[] => {
  const marked = Option.exists(Option.fromUndefinedOr(needle), ({ value }) => value === marker);
  const trace = pipe(
    filters,
    Arr.findFirst(({ key }) => key === TRACE_FILTER),
    Option.map(({ value }) => value),
  );
  if (marked && Arr.contains(datasets, "cloudflare-workers")) {
    return [wideEvent(marker), plainLog(marker)];
  }
  if (marked && Arr.contains(datasets, "otel")) {
    return [nativeSpan(url, "GET")];
  }
  if (Option.contains(trace, "trace-native")) {
    return [nativeSpan("", "portfolio.query")];
  }
  return [];
};

const workerAndApi = (
  received: Ref.Ref<Received>,
): Effect.Effect<
  HttpServerResponse.HttpServerResponse,
  never,
  HttpServerRequest.HttpServerRequest
> =>
  Effect.gen(function* answer() {
    const request = yield* HttpServerRequest.HttpServerRequest;
    if (request.method === "GET") {
      const marker = Option.fromUndefinedOr(request.headers[TRACE_VERIFY_HEADER]);
      yield* Ref.set(received, {
        url: `http://${String(request.headers["host"])}${request.url}`,
        marker: Option.getOrElse(marker, () => "no header"),
      });
      return HttpServerResponse.text("ok");
    }
    const { parameters } = yield* HttpServerRequest.schemaBodyJson(QueryRequest).pipe(Effect.orDie);
    const sent = yield* Ref.get(received);
    const events = eventsFor(parameters, sent);
    return HttpServerResponse.jsonUnsafe({ result: { events: { events } } });
  });

test("--request shows the whole trace its marked request started, native and tail-sampled", () =>
  Effect.gen(function* verified() {
    const received = yield* Ref.make<Received>({ url: "", marker: "" });
    const server = yield* HttpServer.HttpServer;
    yield* server.serve(workerAndApi(received));
    const port = String(portOf(server.address));
    const { shown, failure } = yield* outputOf(port, [
      "--service",
      "portfolio",
      "--request",
      `http://127.0.0.1:${port}/health?mode=check`,
      "--expect",
      "GET",
      "--expect",
      "portfolio.query",
      "--expect",
      "portfolio.render",
    ]);
    const { url, marker } = yield* Ref.get(received);

    expect(failure).toStrictEqual(Option.none());
    expect(url).toMatch(new RegExp(`mode=check.*${marker}=1`, "u"));
    expect(shown).toContain("portfolio.render");
    expect(shown).not.toContain("portfolio.logged");
  }).pipe(Effect.scoped, Effect.provide(services), Effect.runPromise));

/** @hime5 workers-tracing.test.command-boundary.one-second */
const ONE_SECOND = 1;

/** @hime5 workers-tracing.test.command-boundary.busy */
const BUSY = 429;

/** @hime5 workers-tracing.test.command-boundary.passing-time */
const passingTime = TestClock.adjust(Duration.seconds(ONE_SECOND)).pipe(
  Effect.andThen(Effect.yieldNow),
  Effect.forever,
);

test("--wait asks again when the API is busy for a moment", () =>
  Effect.gen(function* busy() {
    const statuses = yield* Ref.make([BUSY, OK]);
    const server = yield* HttpServer.HttpServer;
    yield* server.serve(
      Ref.modify(statuses, ([status = OK, ...rest]) => [status, rest]).pipe(
        Effect.map((status) => HttpServerResponse.jsonUnsafe(RECORDED_BODY, { status })),
      ),
    );
    const { failure } = yield* outputOf(String(portOf(server.address)), [
      "--expect",
      "GET /",
      "--wait",
      "60",
    ]).pipe(Effect.raceFirst(passingTime));

    expect(failure).toStrictEqual(Option.none());
  }).pipe(Effect.scoped, Effect.provide([services, TestClock.layer()]), Effect.runPromise));

import { layerTest } from "@effect/platform-node/NodeHttpServer";
import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Array as Arr, ConfigProvider, Effect, Layer, Schema, String as Str, pipe } from "effect";
import { Command } from "effect/cli";
import { FetchHttpClient, HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http";
import { TestConsole } from "effect/testing";
import { expect, test } from "vite-plus/test";

import { command } from "./trace-timeline-command.ts";

/** @hime5 cloudflare-logs.trace-timeline-command.test.services */
const services = Layer.mergeAll(layerTest, nodeServices, TestConsole.layer, FetchHttpClient.layer);

/** @hime5 cloudflare-logs.trace-timeline-command.test.trace-id */
const TRACE_ID = "b2f494705f17ec3ab6177087b1f0ade8";

/** @hime5 cloudflare-logs.trace-timeline-command.test.ray */
const RAY = "a7191042ebd38be3";

/** @hime5 cloudflare-logs.trace-timeline-command.test.row-limit */
const ROW_LIMIT = 2000;

/** @hime5 cloudflare-logs.trace-timeline-command.test.log */
const LOG = {
  message: "wide_event",
  rayId: RAY,
  attributes: {
    "annotations.traceId": TRACE_ID,
    "annotations.route": "/notes",
    "annotations.method": "GET",
    "annotations.timestampMs": 1_798_549_721_523,
    "annotations.durationMs": 40,
  },
};

/** @hime5 cloudflare-logs.trace-timeline-command.test.query-request */
const QueryRequest = Schema.Struct({ query: Schema.String });

/** @hime5 cloudflare-logs.trace-timeline-command.test.logs-in-order */
const LOGS_IN_ORDER = "ORDER BY timestamp LIMIT 2000";

const answerWith = (
  logs: readonly unknown[],
): Effect.Effect<
  HttpServerResponse.HttpServerResponse,
  never,
  HttpServerRequest.HttpServerRequest
> =>
  Effect.gen(function* answer() {
    const { query } = yield* HttpServerRequest.schemaBodyJson(QueryRequest).pipe(Effect.orDie);
    const data = pipe(
      logs,
      Arr.filter(() => Str.endsWith(LOGS_IN_ORDER)(query)),
    );
    return HttpServerResponse.jsonUnsafe({ data, rows: data.length, statistics: {} });
  });

const shownFor = Effect.fn(function* shownFor(logs: readonly unknown[]) {
  const server = yield* HttpServer.HttpServer;
  yield* server.serve(answerWith(logs));
  const settings = ConfigProvider.fromUnknown({
    CLOUDFLARE_API_BASE_URL: `${HttpServer.formatAddress(server.address)}/client/v4`,
    CLOUDFLARE_API_TOKEN: "token",
    CLOUDFLARE_ACCOUNT_ID: "account",
    TRACE_ID,
  });
  yield* Command.runWith(command, { version: "0.0.0" })([]).pipe(
    Effect.provideService(ConfigProvider.ConfigProvider, settings),
  );
  const lines = yield* TestConsole.logLines;
  return pipe(lines, Arr.map(String), Arr.join("\n"));
});

const shown = (logs: readonly unknown[]): Promise<string> =>
  shownFor(logs).pipe(Effect.scoped, Effect.provide(services), Effect.runPromise);

test("the rows the SQL API answers with become the timeline", () =>
  expect(shown([LOG])).resolves.toBe(
    `trace ${TRACE_ID} rays ${RAY} entries 1\n+0ms 40ms worker GET /notes ray=${RAY}`,
  ));

test("a query that reaches its row limit says that rows are missing", () =>
  expect(shown(Arr.makeBy(ROW_LIMIT, () => LOG))).resolves.toContain(
    "cut: a query reached its row limit",
  ));

test("the query of a printed URL is cut", () => {
  const withQuery = { ...LOG.attributes, "annotations.route": "/notes?args=private" };

  return expect(shown([{ ...LOG, attributes: withQuery }])).resolves.toBe(
    `trace ${TRACE_ID} rays ${RAY} entries 1\n+0ms 40ms worker GET /notes ray=${RAY}`,
  );
});

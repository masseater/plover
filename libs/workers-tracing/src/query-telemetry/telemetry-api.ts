import { Array as Arr, Config, Effect, Option, Redacted, Schema, pipe } from "effect";
import {
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
  HttpIncomingMessage,
} from "effect/http";

import { ObservabilityDenied } from "./observability-denied.ts";

/** @hime5 workers-tracing.telemetry-api.default-api-base-url */
const DEFAULT_API_BASE_URL = "https://api.cloudflare.com/client/v4";

/** @hime5 workers-tracing.telemetry-api.forbidden */
const FORBIDDEN = 403;

/** @hime5 workers-tracing.telemetry-api.api-base-url */
const apiBaseUrl = Config.String("CLOUDFLARE_API_BASE_URL").pipe(
  Config.withDefault(DEFAULT_API_BASE_URL),
);

/** @hime5 workers-tracing.telemetry-api.api-token */
const apiToken = Config.Redacted("CLOUDFLARE_API_TOKEN");

/** @hime5 workers-tracing.telemetry-api.filter */
interface Filter {
  readonly key: string;
  readonly operation: "eq";
  readonly type: "string";
  readonly value: string;
}

/** @hime5 workers-tracing.telemetry-api.otel-query-parameters */
export interface QueryParameters {
  readonly datasets: readonly string[];
  readonly filterCombination: "and";
  readonly filters: readonly Filter[];
  readonly needle?: { readonly value: string };
}

/** @hime5 workers-tracing.telemetry-api.telemetry-request */
interface TelemetryRequest {
  readonly account: string;
  readonly from: number;
  readonly to: number;
  readonly limit: number;
  readonly parameters: QueryParameters;
}

/** @hime5 workers-tracing.telemetry-api.event-rows */
const EventRows = Schema.Array(Schema.Unknown);

/** @hime5 workers-tracing.telemetry-api.event-page */
const EventPage = Schema.Struct({ events: Schema.optional(EventRows) });

/** @hime5 workers-tracing.telemetry-api.telemetry-events */
const TelemetryEvents = Schema.Struct({
  result: Schema.Struct({ events: Schema.optional(EventPage) }),
});

/** @hime5 workers-tracing.telemetry-api.api-errors */
const ApiErrors = Schema.Struct({
  errors: Schema.Array(Schema.Struct({ message: Schema.String })),
});

const deniedBy = Effect.fn(function* deniedBy(response: HttpClientResponse.HttpClientResponse) {
  const { errors } = yield* HttpIncomingMessage.schemaBodyJson(ApiErrors)(response);
  const message = pipe(
    errors,
    Arr.map((error) => error.message),
    Arr.join(", "),
  );
  return yield* ObservabilityDenied.make({
    message: `The Cloudflare API token cannot read Workers Observability (${message}); grant it Workers Observability Read`,
  });
});

const eventsIn = Effect.fn(function* eventsIn(response: HttpClientResponse.HttpClientResponse) {
  const ok = yield* HttpClientResponse.filterStatusOk(response);
  const { result } = yield* HttpIncomingMessage.schemaBodyJson(TelemetryEvents)(ok);
  return pipe(
    Option.fromUndefinedOr(result.events),
    Option.flatMapNullishOr(({ events }) => events),
    Option.getOrElse((): readonly unknown[] => []),
  );
});

/** @internal */
export const queryTelemetry = Effect.fn(function* queryTelemetry({
  account,
  from,
  to,
  limit,
  parameters,
}: TelemetryRequest) {
  const base = yield* apiBaseUrl;
  const token = yield* apiToken;
  const client = yield* HttpClient.HttpClient;
  const request = HttpClientRequest.post(
    `${base}/accounts/${account}/workers/observability/telemetry/query`,
  ).pipe(
    HttpClientRequest.bearerToken(Redacted.value(token)),
    HttpClientRequest.bodyJsonUnsafe({
      queryId: "workers-traces",
      timeframe: { from, to },
      view: "events",
      limit,
      parameters,
    }),
  );
  const response = yield* client.execute(request);
  if (response.status === FORBIDDEN) {
    return yield* deniedBy(response);
  }
  return yield* eventsIn(response);
});

import { Array as Arr, Clock, Duration, Effect, Option, pipe } from "effect";

import { spansOf, wideEventSpansOf } from "#/span/index.ts";
import type { ReceivedSpan } from "#/span/index.ts";

import { queryTelemetry } from "./telemetry-api.ts";
import type { QueryParameters } from "./telemetry-api.ts";

/** @hime5 workers-tracing.spans-query.otel-dataset */
const OTEL_DATASET = "otel";

/** @hime5 workers-tracing.spans-query.workers-dataset */
const WORKERS_DATASET = "cloudflare-workers";

/** @hime5 workers-tracing.spans-query.reader */
type Reader = (event: unknown) => readonly ReceivedSpan[];

/** @hime5 workers-tracing.spans-query.marked-readers */
const MARKED_READERS: readonly Readonly<{ dataset: string; read: Reader }>[] = [
  { dataset: OTEL_DATASET, read: spansOf },
  { dataset: WORKERS_DATASET, read: wideEventSpansOf },
];

/** @hime5 workers-tracing.spans-query.clock-skew-seconds */
const CLOCK_SKEW_SECONDS = 30;

/** @hime5 workers-tracing.spans-query.query */
export type Query = Readonly<{
  account: string;
  service: Option.Option<string>;
  minutes: number;
  limit: number;
  since: Option.Option<number>;
}>;

type Filter = QueryParameters["filters"][number];

const equals = (key: string, value: string): Filter => ({
  key,
  operation: "eq",
  type: "string",
  value,
});

const parametersOf = (
  dataset: string,
  service: Option.Option<string>,
  narrowed: readonly Filter[],
): QueryParameters => ({
  datasets: [dataset],
  filterCombination: "and",
  filters: pipe(
    service,
    Option.map((name) => equals("$metadata.service", name)),
    Option.toArray,
    Arr.appendAll(narrowed),
  ),
});

/** @hime5 workers-tracing.spans-query.answer */
export type Answer = Readonly<{ spans: readonly ReceivedSpan[]; isCut: boolean }>;

const joined = (answers: readonly Answer[]): Answer => ({
  spans: pipe(
    answers,
    Arr.flatMap(({ spans }) => spans),
  ),
  isCut: pipe(
    answers,
    Arr.some(({ isCut }) => isCut),
  ),
});

const answered = Effect.fnUntraced(function* answered(
  { account, minutes, limit, since }: Query,
  parameters: QueryParameters,
  read: Reader = spansOf,
) {
  const to = yield* Clock.currentTimeMillis;
  const from = Option.match(since, {
    onNone: () => to - Duration.toMillis(Duration.minutes(minutes)),
    onSome: (sent) => sent - Duration.toMillis(Duration.seconds(CLOCK_SKEW_SECONDS)),
  });
  const events = yield* queryTelemetry({
    account,
    from,
    to,
    limit,
    parameters,
  });
  return { spans: pipe(events, Arr.flatMap(read)), isCut: events.length >= limit };
});

/** @internal */
export const spansOfService = (query: Query): ReturnType<typeof answered> =>
  answered(query, parametersOf(OTEL_DATASET, query.service, []));

/** @internal */
export const spansOfTraces = Effect.fn(function* spansOfTraces(
  query: Query,
  traceIds: readonly string[],
) {
  const answers = yield* Effect.forEach(
    traceIds,
    (traceId) =>
      answered(
        query,
        parametersOf(OTEL_DATASET, query.service, [equals("$metadata.traceId", traceId)]),
      ),
    { concurrency: "unbounded" },
  );
  return joined(answers);
});

/** @internal */
export const spansMarkedWith = Effect.fn(function* spansMarkedWith(query: Query, marker: string) {
  const answers = yield* Effect.forEach(
    MARKED_READERS,
    ({ dataset, read }) =>
      answered(
        query,
        { ...parametersOf(dataset, query.service, []), needle: { value: marker } },
        read,
      ),
    { concurrency: 1 },
  );
  return joined(answers);
});

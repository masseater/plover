import { CredentialsFromEnv } from "@distilled.cloud/cloudflare/Credentials";
import {
  Array as Arr,
  Config,
  Console,
  DateTime,
  Effect,
  Layer,
  Option,
  Schema,
  pipe,
} from "effect";
import { Command } from "effect/cli";
import { FetchHttpClient } from "effect/http";

import { redactLines } from "#/redact/index.ts";
import {
  HexId,
  LogRow,
  SpanRow,
  isCut as reachedLimit,
  lineOf,
  logEntryOf,
  logsOfTrace,
  querySql,
  raysOf,
  spanEntryOf,
  spansOfRays,
  spansOfTraces,
  spanTraceIdsOf,
  timelineOf,
  traceIdsOf,
  wideEventsOfRay,
} from "#/trace-timeline/index.ts";
import type { Entry, Window } from "#/trace-timeline/index.ts";

/** @hime5 cloudflare-logs.trace-timeline-command.minute */
const MINUTE = 60_000;

/** @hime5 cloudflare-logs.trace-timeline-command.default-minutes */
const DEFAULT_MINUTES = 1440;

const taggedError = Schema.TaggedError;

class NoTraceGiven extends taggedError<NoTraceGiven, { readonly brand: unique symbol }>()(
  "NoTraceGiven",
  { message: Schema.String },
) {}

/** @hime5 cloudflare-logs.trace-timeline-command.read-config */
const readConfig = Effect.all(
  {
    accountId: Config.String("CLOUDFLARE_ACCOUNT_ID"),
    traceId: Config.schema(HexId, "TRACE_ID").pipe(Config.option),
    rayId: Config.schema(HexId, "RAY_ID").pipe(Config.option),
    minutes: Config.Number("MINUTES").pipe(Config.withDefault(DEFAULT_MINUTES)),
  },
  { concurrency: 1 },
);

/** @hime5 cloudflare-logs.trace-timeline-command.start */
interface Start {
  readonly window: Window;
  readonly traceId: Option.Option<string>;
  readonly rayId: Option.Option<string>;
}

/** @hime5 cloudflare-logs.trace-timeline-command.printed */
interface Printed {
  readonly traceIds: readonly string[];
  readonly rays: readonly string[];
  readonly entries: readonly Entry[];
  readonly to: number;
  readonly isCut: boolean;
}

const rowsOf = Effect.fn(function* rowsOf<Row extends Schema.Top>(
  window: Window,
  query: Option.Option<string>,
  row: Row,
) {
  if (Option.isNone(query)) {
    return [];
  }
  return yield* querySql(window, query.value, row);
});

const queryOfIds = (
  ids: readonly string[],
  query: (ids: readonly string[]) => string,
): Option.Option<string> =>
  Option.map(Option.liftPredicate(ids, Arr.isReadonlyArrayNonEmpty), query);

const spansOfRayTraces = Effect.fn(function* spansOfRayTraces(
  window: Window,
  rays: readonly string[],
) {
  const roots = yield* rowsOf(window, queryOfIds(rays, spansOfRays), SpanRow);
  return yield* rowsOf(window, queryOfIds(spanTraceIdsOf(roots), spansOfTraces), SpanRow);
});

const traceIdsOfStart = Effect.fn(function* traceIdsOfStart({ window, traceId, rayId }: Start) {
  if (Option.isSome(traceId)) {
    return [traceId.value];
  }
  if (Option.isSome(rayId)) {
    const wide = yield* querySql(window, wideEventsOfRay(rayId.value), LogRow);
    return traceIdsOf(wide);
  }
  return yield* NoTraceGiven.make({ message: "Set TRACE_ID or RAY_ID." });
});

const printTimeline = Effect.fn(function* printTimeline({
  traceIds,
  rays,
  entries,
  to,
  isCut,
}: Printed) {
  yield* Console.log(
    `trace ${Arr.join(traceIds, ",")} rays ${Arr.join(rays, ",")} entries ${String(entries.length)}`,
  );
  if (isCut) {
    yield* Console.log("cut: a query reached its row limit, so later rows are missing");
  }
  const origin = pipe(
    Arr.head(entries),
    Option.match({ onNone: () => to, onSome: ({ startMs }) => startMs }),
  );
  yield* Effect.forEach(entries, (entry) => Console.log(redactLines(lineOf(origin)(entry))), {
    concurrency: 1,
    discard: true,
  });
});

/** @hime5 cloudflare-logs.trace-timeline-command.trace-timeline */
const traceTimeline = Effect.gen(function* traceTimeline() {
  const { accountId, traceId, rayId, minutes } = yield* readConfig;
  const to = yield* DateTime.now.pipe(Effect.map(DateTime.toEpochMillis));
  const window = { accountId, range: { from: to - minutes * MINUTE, to } };
  const traceIds = yield* traceIdsOfStart({ window, traceId, rayId });
  const logs = yield* rowsOf(window, queryOfIds(traceIds, logsOfTrace), LogRow);
  const rays = Arr.dedupe([...raysOf(logs), ...Option.toArray(rayId)]);
  const spans = yield* spansOfRayTraces(window, rays);
  const logEntries = pipe(logs, Arr.map(logEntryOf), Arr.getSomes);
  const spanEntries = pipe(spans, Arr.map(spanEntryOf), Arr.getSomes);
  yield* printTimeline({
    traceIds,
    rays,
    to,
    isCut: reachedLimit(logs) || reachedLimit(spans),
    entries: timelineOf([...logEntries, ...spanEntries]),
  });
});

/** @hime5 cloudflare-logs.trace-timeline-command.services */
const services = CredentialsFromEnv.pipe(Layer.provideMerge(FetchHttpClient.layer));

/**
 * @hime5 cloudflare-logs.trace-timeline-command.command
 * @internal
 */
export const command = Command.make("trace-timeline", {}, () => traceTimeline).pipe(
  Command.provide(services),
);

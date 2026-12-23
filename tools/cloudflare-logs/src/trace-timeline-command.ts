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

import {
  HexId,
  LogRow,
  SpanRow,
  lineOf,
  logEntryOf,
  logsOfTrace,
  querySql,
  raysOf,
  spanEntryOf,
  spansOfRays,
  timelineOf,
  traceIdsOf,
  wideEventsOfRay,
} from "#/trace-timeline/index.ts";
import type { TimeRange } from "#/window/index.ts";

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

const traceIdsOfStart = Effect.fn(function* traceIdsOfStart(
  accountId: string,
  range: TimeRange,
  traceId: Option.Option<string>,
  rayId: Option.Option<string>,
) {
  if (Option.isSome(traceId)) {
    return [traceId.value];
  }
  if (Option.isSome(rayId)) {
    const wide = yield* querySql(accountId, wideEventsOfRay(rayId.value), range, LogRow);
    return traceIdsOf(wide);
  }
  return yield* Effect.fail(NoTraceGiven.make({ message: "Set TRACE_ID or RAY_ID." }));
});

/** @hime5 cloudflare-logs.trace-timeline-command.trace-timeline */
const traceTimeline = Effect.gen(function* traceTimeline() {
  const { accountId, traceId, rayId, minutes } = yield* readConfig;
  const to = yield* DateTime.now.pipe(Effect.map(DateTime.toEpochMillis));
  const range = { from: to - minutes * MINUTE, to };
  const traceIds = yield* traceIdsOfStart(accountId, range, traceId, rayId);
  const logs = Arr.isReadonlyArrayNonEmpty(traceIds)
    ? yield* querySql(accountId, logsOfTrace(traceIds), range, LogRow)
    : [];
  const rays = Arr.dedupe([...raysOf(logs), ...Option.toArray(rayId)]);
  const spans = Arr.isReadonlyArrayNonEmpty(rays)
    ? yield* querySql(accountId, spansOfRays(rays), range, SpanRow)
    : [];
  const entries = timelineOf([
    ...Arr.getSomes(Arr.map(logs, logEntryOf)),
    ...Arr.getSomes(Arr.map(spans, spanEntryOf)),
  ]);
  yield* Console.log(
    `trace ${Arr.join(traceIds, ",")} rays ${Arr.join(rays, ",")} entries ${String(entries.length)}`,
  );
  const origin = pipe(
    Arr.head(entries),
    Option.match({ onNone: () => to, onSome: ({ startMs }) => startMs }),
  );
  yield* Effect.forEach(entries, (entry) => Console.log(lineOf(origin)(entry)), {
    discard: true,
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

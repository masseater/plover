import { CredentialsFromEnv } from "@distilled.cloud/cloudflare/Credentials";
import { Array as Arr, Config, Console, DateTime, Effect, Layer, Option, pipe } from "effect";
import { Command } from "effect/cli";
import { FetchHttpClient } from "effect/http";

import { mergeLogEvents, readArchiveEvents } from "#/archive/index.ts";
import type { Archived, LogEvent } from "#/archive/index.ts";
import { printIssues, readIssues, serviceKey, withFailures } from "#/issues/index.ts";
import { present, printJson } from "#/print-json/index.ts";
import { readEvents } from "#/read-events/index.ts";
import { splitTimeWindow } from "#/window/index.ts";
import type { TimeRange } from "#/window/index.ts";

type IssuesReport = Parameters<typeof printIssues>[0];

/** @hime5 cloudflare-logs.worker-logs-command.default-limit */
const DEFAULT_LIMIT = 500;

/** @hime5 cloudflare-logs.worker-logs-command.no-amount */
const NO_AMOUNT = 0;

/** @hime5 cloudflare-logs.worker-logs-command.origin */
const ORIGIN = 0;

/** @hime5 cloudflare-logs.worker-logs-command.minute */
const MINUTE = 60_000;

/** @hime5 cloudflare-logs.worker-logs-command.archive-bucket */
const ARCHIVE_BUCKET = "masseater-dev-worker-logs-japan";

/** @hime5 cloudflare-logs.worker-logs-command.archive-prefixes */
const ARCHIVE_PREFIXES: readonly string[] = ["failures", "sample"];

/** @hime5 cloudflare-logs.worker-logs-command.telemetry-query-options */
interface TelemetryQueryOptions {
  readonly accountId: string;
  readonly service: string;
  readonly needle: string;
  readonly limit: number;
  readonly timeframe: TimeRange;
}

/** @hime5 cloudflare-logs.worker-logs-command.worker-logs-config */
interface WorkerLogsConfig {
  readonly accountId: string;
  readonly service: string;
  readonly needle: string;
  readonly limit: number;
  readonly fromMsOption: Option.Option<number>;
  readonly toMsOption: Option.Option<number>;
}

const queryTelemetryEvents = Effect.fn(function* queryTelemetry({
  accountId,
  service,
  needle,
  limit,
  timeframe,
}: TelemetryQueryOptions) {
  const events = yield* readEvents({
    accountId,
    queryId: "worker-logs",
    timeframe,
    filters: [{ key: serviceKey(), operation: "includes", type: "string", value: service }],
    needle,
    limit,
  });
  return pipe(
    events,
    Arr.map(({ timestamp, metadata, workers, source }): LogEvent => ({
      time: timestamp,
      ...present("id", Option.fromNullishOr(metadata.id)),
      ...present("level", Option.fromNullishOr(metadata.level)),
      ...present("service", Option.fromNullishOr(metadata.service)),
      ...present("message", Option.fromNullishOr(metadata.message)),
      ...present("error", Option.fromNullishOr(metadata.error)),
      workers,
      source,
      origin: "telemetry",
    })),
  );
});

/** @hime5 cloudflare-logs.worker-logs-command.read-config */
const readConfig: Effect.Effect<WorkerLogsConfig, Config.ConfigError> = Effect.all(
  {
    accountId: Config.String("CLOUDFLARE_ACCOUNT_ID"),
    service: Config.String("SERVICE"),
    needle: Config.String("NEEDLE").pipe(Config.withDefault("")),
    limit: Config.Number("LIMIT").pipe(Config.withDefault(DEFAULT_LIMIT)),
    fromMsOption: Config.Number("FROM_MS").pipe(Config.option),
    toMsOption: Config.Number("TO_MS").pipe(Config.option),
  },
  { concurrency: 1 },
);

const resolveFromMs = (
  fromMsOption: Option.Option<number>,
  to: number,
): Effect.Effect<number, Config.ConfigError> =>
  Option.match(fromMsOption, {
    onSome: (value) => Effect.succeed(value),
    onNone: () => Config.Number("MINUTES").pipe(Effect.map((minutes) => to - minutes * MINUTE)),
  });

const printEvents = Effect.fn(function* printEvents(
  events: readonly LogEvent[],
  report: Option.Option<IssuesReport>,
) {
  const annotate = Option.match(report, {
    onNone:
      () =>
      (event: LogEvent): LogEvent =>
        event,
    onSome: (found) => withFailures(found),
  });
  yield* Effect.forEach(events, (event) => printJson(annotate(event)), {
    concurrency: 1,
    discard: true,
  });
  yield* Option.match(report, { onNone: () => Effect.void, onSome: printIssues });
});

type Window = ReturnType<typeof splitTimeWindow>;

const reportOf = (
  config: WorkerLogsConfig,
  window: Window,
  requested: TimeRange,
): Effect.Effect<
  Option.Option<IssuesReport>,
  Effect.Error<ReturnType<typeof readIssues>>,
  Effect.Services<ReturnType<typeof readIssues>>
> =>
  Option.match(window.telemetry, {
    onNone: () => Effect.succeedNone,
    onSome: (counted) =>
      readIssues({
        accountId: config.accountId,
        service: config.service,
        needle: config.needle,
        counted,
        requested,
      }).pipe(Effect.asSome),
  });

const telemetryOf = (
  config: WorkerLogsConfig,
  window: Window,
): ReturnType<typeof queryTelemetryEvents> | Effect.Effect<readonly LogEvent[]> =>
  Option.match(window.telemetry, {
    onNone: () => Effect.succeed(Arr.empty<LogEvent>()),
    onSome: (timeframe) =>
      queryTelemetryEvents({
        accountId: config.accountId,
        service: config.service,
        needle: config.needle,
        limit: config.limit,
        timeframe,
      }),
  });

const archiveOf = (
  config: WorkerLogsConfig,
  window: Window,
): ReturnType<typeof readArchiveEvents> | Effect.Effect<Archived> =>
  Option.match(window.archive, {
    onNone: () => Effect.succeed({ events: Arr.empty<LogEvent>(), skipped: NO_AMOUNT }),
    onSome: (range) =>
      readArchiveEvents({
        accountId: config.accountId,
        bucketName: ARCHIVE_BUCKET,
        prefixes: ARCHIVE_PREFIXES,
        range,
        filter: {
          service: config.service,
          needle: config.needle,
          from: range.from,
          to: range.to,
        },
      }),
  });

const notesOf = (
  { events, isCut }: ReturnType<typeof mergeLogEvents>,
  skipped: number,
): readonly string[] => {
  const unreadable = Option.liftPredicate(skipped, (lines) => lines > ORIGIN);
  return Arr.getSomes([
    Option.some(`count ${String(events.length)}`),
    Option.liftPredicate("cut at LIMIT: raise it or read a shorter period", () => isCut),
    unreadable.pipe(Option.map((lines) => `skipped ${String(lines)} unreadable archive lines`)),
  ]);
};

/** @hime5 cloudflare-logs.worker-logs-command.worker-logs */
const workerLogs = Effect.gen(function* workerLogs() {
  const config = yield* readConfig;
  const nowMs = yield* DateTime.now.pipe(Effect.map(DateTime.toEpochMillis));
  const to = Option.getOrElse(config.toMsOption, () => nowMs);
  const from = yield* resolveFromMs(config.fromMsOption, to);
  const window = splitTimeWindow({
    from,
    to,
    now: nowMs,
  });
  const report = yield* reportOf(config, window, { from, to });
  const [telemetryEvents, archived] = yield* Effect.all(
    [telemetryOf(config, window), archiveOf(config, window)],
    { concurrency: 1 },
  );
  const merged = mergeLogEvents(telemetryEvents, archived.events, config.limit);
  yield* Effect.forEach(notesOf(merged, archived.skipped), (note) => Console.log(note), {
    concurrency: 1,
    discard: true,
  });
  yield* printEvents(merged.events, report);
});

/** @hime5 cloudflare-logs.worker-logs-command.services */
const services = CredentialsFromEnv.pipe(Layer.provideMerge(FetchHttpClient.layer));

/**
 * @hime5 cloudflare-logs.worker-logs-command.command
 * @internal
 */
export const command = Command.make("worker-logs", {}, () => workerLogs).pipe(
  Command.provide(services),
);

import { CredentialsFromEnv } from "@distilled.cloud/cloudflare/Credentials";
import { queryObservabilityTelemetry } from "@distilled.cloud/cloudflare/workers";
import { runMain } from "@r_masseater/node-repo/node-main";
import {
  Array as Arr,
  Config,
  Console,
  DateTime,
  Effect,
  Layer,
  Option,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { FetchHttpClient } from "effect/http";

import { mergeLogEvents, readArchiveEvents } from "#/archive/index.ts";
import type { LogEvent } from "#/archive/index.ts";
import { needleOf, printIssues, readIssues, withFailures } from "#/issues/index.ts";
import type { IssuesReport } from "#/issues/index.ts";
import { redactValue } from "#/redact/index.ts";
import { splitTimeWindow } from "#/window/index.ts";
import type { TimeRange } from "#/window/index.ts";

/** @hime5 cloudflare-logs.worker-logs-command.default-limit */
const DEFAULT_LIMIT = 500;

/** @hime5 cloudflare-logs.worker-logs-command.minute */
const MINUTE = 60_000;

/** @hime5 cloudflare-logs.worker-logs-command.default-archive-bucket */
const DEFAULT_ARCHIVE_BUCKET = "masseater-dev-worker-logs-japan";

/** @hime5 cloudflare-logs.worker-logs-command.default-archive-prefixes */
const DEFAULT_ARCHIVE_PREFIXES = "failures,sample";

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
  readonly archiveBucket: string;
  readonly archivePrefixes: readonly string[];
  readonly includeArchiveForRecent: boolean;
}

/** @hime5 cloudflare-logs.worker-logs-command.encode-json */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

const printJson = (value: unknown): Effect.Effect<void, Schema.SchemaError> =>
  encodeJson(redactValue(value)).pipe(Effect.flatMap((json) => Console.log(json)));

const parsePrefixes = (raw: string): readonly string[] =>
  pipe(Str.split(raw, ","), Arr.map(Str.trim), Arr.filter(Str.isNonEmpty));

const optionalField = (
  key: string,
  value: string | null | undefined,
): Readonly<Record<string, string>> =>
  Option.match(Option.fromNullishOr(value), {
    onNone: () => ({}),
    onSome: (found) => ({ [key]: found }),
  });

const queryTelemetryEvents = Effect.fn("cloudflare-logs.query-telemetry")(function* queryTelemetry({
  accountId,
  service,
  needle,
  limit,
  timeframe,
}: TelemetryQueryOptions) {
  const result = yield* queryObservabilityTelemetry({
    accountId,
    queryId: "worker-logs",
    view: "events",
    limit,
    timeframe,
    parameters: {
      filters: [
        { key: "$metadata.service", operation: "includes", type: "string", value: service },
      ],
      ...needleOf(needle),
    },
  });
  return pipe(
    Option.fromNullishOr(result.events),
    Option.flatMap(({ events: found }) => Option.fromNullishOr(found)),
    Option.getOrElse(() => Arr.empty()),
    Arr.map(({ timestamp, metadata, workers, source }): LogEvent => ({
      time: timestamp,
      ...optionalField("id", metadata.id),
      ...optionalField("level", metadata.level),
      ...optionalField("service", metadata.service),
      ...optionalField("message", metadata.message),
      ...optionalField("error", metadata.error),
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
    archiveBucket: Config.String("LOG_ARCHIVE_BUCKET").pipe(
      Config.withDefault(DEFAULT_ARCHIVE_BUCKET),
      Config.map(Str.trim),
    ),
    archivePrefixes: Config.String("LOG_ARCHIVE_PREFIXES").pipe(
      Config.withDefault(DEFAULT_ARCHIVE_PREFIXES),
      Config.map(parsePrefixes),
    ),
    includeArchiveForRecent: Config.Boolean("INCLUDE_ARCHIVE_FOR_RECENT").pipe(
      Config.withDefault(false),
    ),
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

const printEvents = Effect.fn("cloudflare-logs.print-events")(function* printEvents(
  events: readonly LogEvent[],
  report: Option.Option<IssuesReport>,
) {
  const annotate = Option.match(report, {
    onNone:
      () =>
      (event: LogEvent): unknown =>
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
): ReturnType<typeof readArchiveEvents> | Effect.Effect<readonly LogEvent[]> =>
  window.archive.pipe(
    Option.filter(() => Str.isNonEmpty(config.archiveBucket)),
    Option.match({
      onNone: () => Effect.succeed(Arr.empty<LogEvent>()),
      onSome: (range) =>
        readArchiveEvents({
          accountId: config.accountId,
          bucketName: config.archiveBucket,
          prefixes: config.archivePrefixes,
          range,
          filter: {
            service: config.service,
            needle: config.needle,
            from: range.from,
            to: range.to,
          },
        }),
    }),
  );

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
    includeArchiveForRecent: config.includeArchiveForRecent,
  });
  const report = yield* reportOf(config, window, { from, to });
  const [telemetryEvents, archiveEvents] = yield* Effect.all(
    [telemetryOf(config, window), archiveOf(config, window)],
    { concurrency: 1 },
  );
  const events = mergeLogEvents(telemetryEvents, archiveEvents, config.limit);
  yield* Console.log(`count ${String(events.length)}`);
  yield* printEvents(events, report);
});

/** @hime5 cloudflare-logs.worker-logs-command.services */
const services = CredentialsFromEnv.pipe(Layer.provideMerge(FetchHttpClient.layer));

export const runWorkerLogs = (): void => {
  services.pipe(
    Layer.build,
    Effect.flatMap((context) => Effect.provideContext(workerLogs, context)),
    Effect.scoped,
    runMain("worker-logs"),
  );
};

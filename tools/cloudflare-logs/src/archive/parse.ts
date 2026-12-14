import {
  Array as Arr,
  DateTime,
  Effect,
  Option,
  Predicate,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";

/** @hime5 cloudflare-logs.archive.parse.log-origin */
export type LogOrigin = "telemetry" | "r2";

/** @hime5 cloudflare-logs.archive.parse.log-event */
export interface LogEvent {
  readonly id?: string;
  readonly time: number;
  readonly level?: string;
  readonly service?: string;
  readonly message?: string;
  readonly error?: string;
  readonly workers?: unknown;
  readonly source?: unknown;
  readonly origin: LogOrigin;
}

/** @hime5 cloudflare-logs.archive.parse.tagged-error */
const taggedError = Schema.TaggedError;

export class DecompressError extends taggedError<
  DecompressError,
  { readonly brand: unique symbol }
>()("DecompressError", { cause: Schema.Unknown }) {}

/** @hime5 cloudflare-logs.archive.parse.trace-message-input */
interface TraceMessageInput {
  readonly logMessages: readonly string[];
  readonly error: Option.Option<string>;
  readonly eventType: Option.Option<string>;
  readonly outcome: Option.Option<string>;
}

/** @hime5 cloudflare-logs.archive.parse.gzip-header-size */
const GZIP_HEADER_SIZE = 2;

/** @hime5 cloudflare-logs.archive.parse.gzip-magic-first */
const GZIP_MAGIC_FIRST = 31;

/** @hime5 cloudflare-logs.archive.parse.gzip-magic-second */
const GZIP_MAGIC_SECOND = 139;

/** @hime5 cloudflare-logs.archive.parse.zero */
const ZERO = 0;

/** @hime5 cloudflare-logs.archive.parse.one */
const ONE = 1;

/** @hime5 cloudflare-logs.archive.parse.unknown-rank */
const UNKNOWN_RANK = -1;

/** @hime5 cloudflare-logs.archive.parse.utf8-decoder */
const UTF8_DECODER = new TextDecoder();

/** @hime5 cloudflare-logs.archive.parse.json-record-schema */
const JSON_RECORD_SCHEMA = Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown));

/** @hime5 cloudflare-logs.archive.parse.decode-json-record */
const decodeJsonRecord = Schema.decodeUnknownOption(JSON_RECORD_SCHEMA);

/** @hime5 cloudflare-logs.archive.parse.encode-json-unknown */
const encodeJsonUnknown = Schema.encodeOption(Schema.fromJsonString(Schema.Unknown));

/** @hime5 cloudflare-logs.archive.parse.level-rank */
const LEVEL_RANK: Readonly<Record<string, number>> = {
  error: 4,
  warn: 3,
  warning: 3,
  info: 2,
  log: 1,
  debug: 0,
};

const isGzipBytes = (bytes: Uint8Array): boolean =>
  bytes.length >= GZIP_HEADER_SIZE &&
  bytes[ZERO] === GZIP_MAGIC_FIRST &&
  bytes[ONE] === GZIP_MAGIC_SECOND;

export const decompressArchiveBytes = (
  bytes: Uint8Array,
): Effect.Effect<string, DecompressError> => {
  if (!isGzipBytes(bytes)) {
    return Effect.succeed(UTF8_DECODER.decode(bytes));
  }
  return Effect.tryPromise({
    try: () =>
      new Response(
        new Blob([Uint8Array.from(bytes)]).stream().pipeThrough(new DecompressionStream("gzip")),
      ).text(),
    catch: (cause) => DecompressError.make({ cause }),
  });
};

const nonEmptyString = (value: unknown): Option.Option<string> => {
  if (Predicate.isString(value)) {
    return Option.liftPredicate(value, Str.isNonEmpty);
  }
  return Option.none();
};

const finiteTimestamp = (value: unknown): Option.Option<number> => {
  if (Predicate.isNumber(value) && Number.isFinite(value)) {
    return Option.some(value);
  }
  if (Predicate.isString(value) && Str.isNonEmpty(value)) {
    return Option.map(DateTime.make(value), DateTime.toEpochMillis);
  }
  return Option.none();
};

const firstOfKeys = <Value>(
  record: Readonly<Record<string, unknown>>,
  keys: readonly string[],
  parse: (raw: unknown) => Option.Option<Value>,
): Option.Option<Value> =>
  Arr.reduce(keys, Option.none<Value>(), (found, key) =>
    Option.orElse(found, () => Option.flatMap(Rec.get(record, key), parse)),
  );

const stringifyPart = (value: unknown): string => {
  if (Predicate.isString(value)) {
    return value;
  }
  if (Predicate.isNumber(value) || Predicate.isBoolean(value)) {
    return String(value);
  }
  return Option.getOrElse(encodeJsonUnknown(value), () => "");
};

const formatRecordEntry = (
  entry: unknown,
  fromObject: (record: Readonly<Record<string, unknown>>) => Option.Option<string>,
): Option.Option<string> => {
  if (Predicate.isString(entry)) {
    return Option.liftPredicate(entry, Str.isNonEmpty);
  }
  if (!Predicate.isObject(entry)) {
    return Option.none();
  }
  return fromObject(entry);
};

const formatLogEntry = (entry: unknown): Option.Option<string> =>
  formatRecordEntry(entry, (record) =>
    Option.orElse(Rec.get(record, "Message"), () => Rec.get(record, "message")).pipe(
      Option.flatMap((message) => {
        if (Arr.isArray(message)) {
          const joined = pipe(
            message,
            Arr.map(stringifyPart),
            Arr.filter(Str.isNonEmpty),
            Arr.join(" "),
          );
          return Option.liftPredicate(joined, Str.isNonEmpty);
        }
        return nonEmptyString(message);
      }),
    ),
  );

const formatExceptionEntry = (entry: unknown): Option.Option<string> =>
  formatRecordEntry(entry, (record) => {
    const name = firstOfKeys(record, ["Name", "name"], nonEmptyString);
    const message = firstOfKeys(record, ["Message", "message"], nonEmptyString);
    if (Option.isSome(name) && Option.isSome(message)) {
      return Option.some(`${name.value}: ${message.value}`);
    }
    return Option.orElse(message, () => name);
  });

const highestLogLevel = (logs: readonly unknown[]): Option.Option<string> => {
  const levels = pipe(
    logs,
    Arr.flatMap((entry) => {
      if (Predicate.isObject(entry)) {
        return Arr.fromOption(firstOfKeys(entry, ["Level", "level"], nonEmptyString));
      }
      return Arr.empty<string>();
    }),
  );
  return Arr.reduce(levels, Option.none<string>(), (best, current) => {
    if (Option.isNone(best)) {
      return Option.some(current);
    }
    const bestRank = Option.getOrElse(
      Rec.get(LEVEL_RANK, Str.toLowerCase(best.value)),
      () => UNKNOWN_RANK,
    );
    const currentRank = Option.getOrElse(
      Rec.get(LEVEL_RANK, Str.toLowerCase(current)),
      () => UNKNOWN_RANK,
    );
    if (currentRank > bestRank) {
      return Option.some(current);
    }
    return best;
  });
};

const arrayField = (record: Readonly<Record<string, unknown>>, key: string): readonly unknown[] =>
  Option.match(Rec.get(record, key), {
    onNone: () => Arr.empty(),
    onSome: (raw) => {
      if (Arr.isArray(raw)) {
        return raw;
      }
      return Arr.empty();
    },
  });

const optionalEntry = (
  key: string,
  value: Option.Option<unknown>,
): Readonly<Record<string, unknown>> =>
  Option.match(value, {
    onNone: () => ({}),
    onSome: (found) => ({ [key]: found }),
  });

const isTraceRecord = (record: Readonly<Record<string, unknown>>): boolean =>
  Rec.has(record, "EventTimestampMs") ||
  Rec.has(record, "ScriptName") ||
  Rec.has(record, "Outcome") ||
  Rec.has(record, "EventType");

const traceError = (
  exceptions: readonly unknown[],
  outcome: Option.Option<string>,
): Option.Option<string> => {
  const exceptionMessages = pipe(
    exceptions,
    Arr.flatMap((entry) => Arr.fromOption(formatExceptionEntry(entry))),
  );
  if (Arr.isReadonlyArrayNonEmpty(exceptionMessages)) {
    return Option.some(Arr.join(exceptionMessages, "; "));
  }
  return outcome.pipe(Option.filter((value) => value !== "ok"));
};

const traceMessage = ({
  logMessages,
  error,
  eventType,
  outcome,
}: TraceMessageInput): Option.Option<string> => {
  if (Arr.isReadonlyArrayNonEmpty(logMessages)) {
    return Option.some(Arr.join(logMessages, "\n"));
  }
  if (Option.isSome(error)) {
    return error;
  }
  if (Option.isSome(eventType) && Option.isSome(outcome)) {
    return Option.some(`${eventType.value} ${outcome.value}`);
  }
  return eventType;
};

const buildTraceEvent = (time: number, record: Readonly<Record<string, unknown>>): LogEvent => {
  const eventType = firstOfKeys(record, ["EventType"], nonEmptyString);
  const outcome = firstOfKeys(record, ["Outcome"], nonEmptyString);
  const logs = arrayField(record, "Logs");
  const exceptions = arrayField(record, "Exceptions");
  const rawEvent = Rec.get(record, "Event");
  const error = traceError(exceptions, outcome);
  const logMessages = pipe(
    logs,
    Arr.flatMap((entry) => Arr.fromOption(formatLogEntry(entry))),
  );
  return {
    time,
    level: Option.match(error, {
      onSome: () => "error",
      onNone: () => Option.getOrElse(highestLogLevel(logs), () => "info"),
    }),
    ...optionalEntry("service", firstOfKeys(record, ["ScriptName", "service"], nonEmptyString)),
    ...optionalEntry("message", traceMessage({ logMessages, error, eventType, outcome })),
    ...optionalEntry("error", error),
    workers: {
      ...optionalEntry("eventType", eventType),
      ...optionalEntry("outcome", outcome),
      ...optionalEntry("event", rawEvent),
      ...optionalEntry("logs", Option.liftPredicate(logs, Arr.isReadonlyArrayNonEmpty)),
      ...optionalEntry("exceptions", Option.liftPredicate(exceptions, Arr.isReadonlyArrayNonEmpty)),
    },
    ...optionalEntry(
      "source",
      Option.orElse(Rec.get(record, "source"), () => rawEvent),
    ),
    origin: "r2",
  };
};

const parseTraceEvent = (record: Readonly<Record<string, unknown>>): Option.Option<LogEvent> =>
  Option.map(
    firstOfKeys(record, ["EventTimestampMs", "timestamp", "time"], finiteTimestamp),
    (time) => buildTraceEvent(time, record),
  );

const parseGenericEvent = (record: Readonly<Record<string, unknown>>): Option.Option<LogEvent> =>
  Option.map(firstOfKeys(record, ["time", "timestamp", "ts"], finiteTimestamp), (time) => ({
    time,
    ...optionalEntry("level", firstOfKeys(record, ["level"], nonEmptyString)),
    ...optionalEntry("service", firstOfKeys(record, ["service", "scriptName"], nonEmptyString)),
    ...optionalEntry("message", firstOfKeys(record, ["message", "msg"], nonEmptyString)),
    ...optionalEntry("error", firstOfKeys(record, ["error"], nonEmptyString)),
    ...optionalEntry("workers", Rec.get(record, "workers")),
    source: Option.getOrElse(Rec.get(record, "source"), () => record),
    origin: "r2",
  }));

const parseLine = (line: string): Option.Option<LogEvent> => {
  const trimmed = Str.trim(line);
  if (Str.isEmpty(trimmed)) {
    return Option.none();
  }
  return Option.flatMap(decodeJsonRecord(trimmed), (record) => {
    if (isTraceRecord(record)) {
      return parseTraceEvent(record);
    }
    return parseGenericEvent(record);
  });
};

export const parseArchiveNdjson = (text: string): readonly LogEvent[] =>
  pipe(
    Str.split(text, "\n"),
    Arr.flatMap((line) => Arr.fromOption(parseLine(line))),
  );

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
  Predicate,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { FetchHttpClient } from "effect/http";

/** @hime5 cloudflare-logs.worker-logs-command.limit */
const LIMIT = 500;

/** @hime5 cloudflare-logs.worker-logs-command.minute */
const MINUTE = 60_000;

/** @hime5 cloudflare-logs.worker-logs-command.secret-keys */
const SECRET_KEYS: readonly string[] = ["context=", "token="];

const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

const redactToken = (token: string): string =>
  pipe(
    SECRET_KEYS,
    Arr.findFirst((prefix) => Str.startsWith(prefix)(token)),
    Option.match({ onNone: () => token, onSome: (prefix) => `${prefix}***` }),
  );

const redactSegment = (segment: string): string =>
  pipe(Str.split(segment, "&"), Arr.map(redactToken), Arr.join("&"));

const stripQuery = (text: string): string => {
  if (URL.canParse(text)) {
    const parsed = new URL(text);
    parsed.search = "";
    return parsed.toString();
  }
  return Arr.headNonEmpty(Str.split(text, "?"));
};

const redactString = (text: string): string =>
  pipe(stripQuery(text), Str.split(" "), Arr.map(redactSegment), Arr.join(" "));

const redactValue = (value: unknown): unknown => {
  if (Predicate.isString(value)) {
    return redactString(value);
  }
  if (Arr.isArray(value)) {
    return pipe(value, Arr.map(redactValue));
  }
  if (Predicate.isObject(value)) {
    return pipe(value, Rec.map(redactValue));
  }
  return value;
};

const printJson = (value: unknown): Effect.Effect<void, Schema.SchemaError> =>
  encodeJson(redactValue(value)).pipe(Effect.flatMap((json) => Console.log(json)));

const needleOf = (needle: string): { readonly needle?: { readonly value: string } } =>
  pipe(
    Option.liftPredicate(needle, Str.isNonEmpty),
    Option.match({ onNone: () => ({}), onSome: (value) => ({ needle: { value } }) }),
  );

/** @hime5 cloudflare-logs.worker-logs-command.worker-logs */
const workerLogs = Effect.gen(function* workerLogs() {
  const accountId = yield* Config.String("CLOUDFLARE_ACCOUNT_ID");
  const minutes = yield* Config.Number("MINUTES");
  const needle = yield* Config.String("NEEDLE").pipe(Config.withDefault(""));
  const service = yield* Config.String("SERVICE");
  const now = yield* DateTime.now;
  const to = DateTime.toEpochMillis(now);
  const result = yield* queryObservabilityTelemetry({
    accountId,
    queryId: "worker-logs",
    view: "events",
    limit: LIMIT,
    timeframe: { from: to - minutes * MINUTE, to },
    parameters: {
      filters: [
        { key: "$metadata.service", operation: "includes", type: "string", value: service },
      ],
      ...needleOf(needle),
    },
  });
  const events = pipe(
    Option.fromNullishOr(result.events),
    Option.flatMap(({ events: found }) => Option.fromNullishOr(found)),
    Option.getOrElse(() => Arr.empty()),
  );
  yield* Console.log(`count ${String(events.length)}`);
  yield* Effect.forEach(
    events,
    ({ timestamp, metadata, workers, source }) =>
      printJson({
        time: timestamp,
        level: metadata.level,
        service: metadata.service,
        message: metadata.message,
        error: metadata.error,
        workers,
        source,
      }),
    { concurrency: 1, discard: true },
  );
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

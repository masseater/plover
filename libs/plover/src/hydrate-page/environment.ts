import type { Attributes } from "@opentelemetry/api";
import type { LogRecordProcessor } from "@opentelemetry/sdk-logs";
import type { SpanProcessor } from "@opentelemetry/sdk-trace";
import { Function, Option, Record as Rec, Schema, pipe } from "effect";

/** @hime5 plover.environment.connection */
const Connection = Schema.Struct({
  effectiveType: Schema.optional(Schema.String),
  rtt: Schema.optional(Schema.Finite),
  downlink: Schema.optional(Schema.Finite),
  saveData: Schema.optional(Schema.Boolean),
});

const decodeConnection = Schema.decodeUnknownOption(Connection);

const decodeNumber = Schema.decodeUnknownOption(Schema.Finite);

/** @hime5 plover.environment.no-connection */
const NO_CONNECTION: typeof Connection.Type = {};

const hasConnection = (nav: Navigator): nav is Navigator & Record<"connection", unknown> =>
  "connection" in nav;

const hasDeviceMemory = (nav: Navigator): nav is Navigator & Record<"deviceMemory", unknown> =>
  "deviceMemory" in nav;

const connectionOf = (): typeof Connection.Type =>
  pipe(
    Option.liftPredicate(navigator, hasConnection),
    Option.flatMap((nav) => decodeConnection(nav.connection)),
    Option.getOrElse(() => NO_CONNECTION),
  );

const deviceMemoryOf = (): Option.Option<number> =>
  pipe(
    Option.liftPredicate(navigator, hasDeviceMemory),
    Option.flatMap((nav) => decodeNumber(nav.deviceMemory)),
  );

const isPresent = (value: unknown): value is string | number | boolean =>
  typeof value === "string" || typeof value === "number" || typeof value === "boolean";

/** @internal */
export const environmentAttributes = (): Attributes => {
  const connection = connectionOf();
  return pipe(
    {
      "browser.connection.effective_type": connection.effectiveType,
      "browser.connection.rtt": connection.rtt,
      "browser.connection.downlink": connection.downlink,
      "browser.connection.save_data": connection.saveData,
      "browser.device_memory": Option.getOrNull(deviceMemoryOf()),
      "browser.hardware_concurrency": navigator.hardwareConcurrency,
      "browser.screen.width": screen.width,
      "browser.screen.height": screen.height,
      "browser.viewport.width": globalThis.innerWidth,
      "browser.viewport.height": globalThis.innerHeight,
    },
    Rec.filter(isPresent),
  );
};

const settled = (): Promise<void> => Promise.resolve();

/**
 * @hime5 plover.environment.environment-logs
 * @internal
 */
export const environmentLogs: LogRecordProcessor = {
  onEmit: (record): void => {
    record.setAttributes(environmentAttributes());
  },
  forceFlush: settled,
  shutdown: settled,
};

/**
 * @hime5 plover.environment.environment-spans
 * @internal
 */
export const environmentSpans: SpanProcessor = {
  onStart: (span): void => {
    span.setAttributes(environmentAttributes());
  },
  onEnd: Function.constVoid,
  forceFlush: settled,
  shutdown: settled,
};

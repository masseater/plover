import { Array as Arr, DateTime, Effect, Schema } from "effect";
import { describe, expect, test } from "vite-plus/test";

import { matchesEventFilter, mergeLogEvents } from "./filter.ts";
import { decompressArchiveBytes, parseArchiveNdjson } from "./parse.ts";
import type { LogEvent } from "./parse.ts";

/** @hime5 cloudflare-logs.archive.parse.test.encoder */
const ENCODER = new TextEncoder();

/** @hime5 cloudflare-logs.archive.parse.test.encode-json */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

const utcMillis = (iso: string): number => DateTime.toEpochMillis(DateTime.makeUnsafe(iso));

/** @hime5 cloudflare-logs.archive.parse.test.t1 */
const T1 = utcMillis("2026-12-01T10:00:00Z");

/** @hime5 cloudflare-logs.archive.parse.test.t2 */
const T2 = utcMillis("2026-12-01T10:05:00Z");

/** @hime5 cloudflare-logs.archive.parse.test.t3 */
const T3 = utcMillis("2026-12-01T10:10:00Z");

/** @hime5 cloudflare-logs.archive.parse.test.t4 */
const T4 = utcMillis("2026-12-01T10:15:00Z");

/** @hime5 cloudflare-logs.archive.parse.test.zero */
const ZERO = 0;

/** @hime5 cloudflare-logs.archive.parse.test.one */
const ONE = 1;

/** @hime5 cloudflare-logs.archive.parse.test.two */
const TWO = 2;

const gzipBytes = (text: string): Effect.Effect<Uint8Array> =>
  Effect.promise(() =>
    new Response(
      new Blob([ENCODER.encode(text)]).stream().pipeThrough(new CompressionStream("gzip")),
    ).arrayBuffer(),
  ).pipe(Effect.map((buffer) => new Uint8Array(buffer)));

describe("decompressArchiveBytes", () => {
  test("decompresses gzip payloads detected by magic bytes", () =>
    Effect.runPromise(
      Effect.gen(function* checkGzip() {
        const payload = '{"time":1000,"message":"compressed"}\n';
        const gzipped = yield* gzipBytes(payload);
        const decoded = yield* decompressArchiveBytes(gzipped);

        expect(decoded).toBe(payload);
      }),
    ));

  test("decodes plain UTF-8 NDJSON payloads when not gzipped", () =>
    Effect.runPromise(
      Effect.gen(function* checkPlain() {
        const payload = '{"time":1000,"message":"plain"}\n';
        const decoded = yield* decompressArchiveBytes(ENCODER.encode(payload));

        expect(decoded).toBe(payload);
      }),
    ));
});

describe("parseArchiveNdjson trace and generic lines", () => {
  test("parses trace and generic lines while skipping blank or malformed lines", () =>
    Effect.runPromise(
      Effect.gen(function* checkMixed() {
        const traceLine = yield* encodeJson({
          EventTimestampMs: T1,
          EventType: "fetch",
          Outcome: "exception",
          ScriptName: "masseater-api",
          Event: { Request: { Method: "GET", URL: "https://masseater.dev/api" } },
          Logs: [
            { Level: "info", Message: ["handling", "request"], TimestampMs: T1 },
            { Level: "warn", Message: ["slow upstream"], TimestampMs: T1 },
          ],
          Exceptions: [{ Name: "TypeError", Message: "boom", TimestampMs: T1 }],
        });
        const genericLine = yield* encodeJson({
          time: T2,
          level: "info",
          service: "masseater-web",
          message: "generic log",
          source: { path: "/home" },
        });
        const events = parseArchiveNdjson(
          Arr.join(["", "not-json", traceLine, genericLine, "   "], "\n"),
        );

        expect(events).toHaveLength(TWO);
        expect(events[ZERO]).toMatchObject({
          time: T1,
          level: "error",
          service: "masseater-api",
          message: "handling request\nslow upstream",
          error: "TypeError: boom",
          origin: "r2",
        });
        expect(events[ONE]).toMatchObject({
          time: T2,
          level: "info",
          service: "masseater-web",
          message: "generic log",
          origin: "r2",
        });
      }),
    ));
});

describe("parseArchiveNdjson ok trace events", () => {
  test("derives level from Logs when trace event outcome is ok", () =>
    Effect.runPromise(
      Effect.gen(function* checkOkTrace() {
        const line = yield* encodeJson({
          EventTimestampMs: T1,
          EventType: "scheduled",
          Outcome: "ok",
          ScriptName: "cron-worker",
          Logs: [
            { Level: "debug", Message: ["start"] },
            { Level: "warn", Message: ["retrying"] },
          ],
          Exceptions: [],
        });
        const events = parseArchiveNdjson(line);

        expect(events).toHaveLength(ONE);
        expect(events[ZERO]).toMatchObject({
          time: T1,
          level: "warn",
          service: "cron-worker",
          message: "start\nretrying",
          origin: "r2",
        });
      }),
    ));
});

describe("matchesEventFilter", () => {
  test("filters by service substring, needle across fields, and timestamp bounds", () => {
    const event: LogEvent = {
      time: T2,
      level: "error",
      service: "masseater-api-prod",
      message: "request failed",
      error: "UpstreamTimeout",
      workers: { eventType: "fetch", logs: [{ Message: ["trace-id-42"] }] },
      source: { region: "nrt" },
      origin: "r2",
    };

    expect(
      matchesEventFilter({ service: "masseater-api", needle: "trace-id-42", from: T1, to: T3 })(
        event,
      ),
    ).toBe(true);
    expect(
      matchesEventFilter({ service: "masseater-api", needle: "nrt", from: T1, to: T3 })(event),
    ).toBe(true);
    expect(
      matchesEventFilter({ service: "other-worker", needle: "", from: T1, to: T3 })(event),
    ).toBe(false);
    expect(
      matchesEventFilter({ service: "masseater-api", needle: "missing", from: T1, to: T3 })(event),
    ).toBe(false);
    expect(
      matchesEventFilter({ service: "masseater-api", needle: "", from: T3, to: T4 })(event),
    ).toBe(false);
  });
});

describe("mergeLogEvents", () => {
  test("merges, deduplicates identical events, sorts by time descending, and truncates to limit", () => {
    const telemetryEvent: LogEvent = {
      time: T2,
      level: "error",
      service: "api",
      message: "failed",
      origin: "telemetry",
    };
    const duplicateArchiveEvent: LogEvent = {
      time: T2,
      level: "error",
      service: "api",
      message: "failed",
      origin: "r2",
    };
    const olderArchiveEvent: LogEvent = {
      time: T1,
      level: "info",
      service: "api",
      message: "older",
      origin: "r2",
    };
    const newestTelemetryEvent: LogEvent = {
      time: T3,
      level: "warn",
      service: "api",
      message: "newest",
      origin: "telemetry",
    };

    const merged = mergeLogEvents(
      [telemetryEvent, newestTelemetryEvent],
      [duplicateArchiveEvent, olderArchiveEvent],
      TWO,
    );

    expect(merged).toStrictEqual([newestTelemetryEvent, telemetryEvent]);
  });
});

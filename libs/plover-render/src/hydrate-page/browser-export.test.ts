import { BatchLogRecordProcessor, LoggerProvider } from "@opentelemetry/sdk-logs";
import type { LogRecordExporter } from "@opentelemetry/sdk-logs";
import { Array as Arr, Effect, MutableRef, String as Str, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { chunksOf, handedOverLogs } from "./browser-export.ts";

/** @hime5 plover.browser-export.test.item-bytes */
const ITEM_BYTES = 1000;

/** @hime5 plover.browser-export.test.per-request */
const PER_REQUEST = 30;

/** @hime5 plover.browser-export.test.many */
const MANY = 300;

/** @hime5 plover.browser-export.test.first */
const FIRST = 1;

/** @hime5 plover.browser-export.test.one */
const ONE = [FIRST];

const bytes = (items: readonly number[]): number => items.length * ITEM_BYTES;

test("続けて送る 2 回が keepalive の 60 KiB に一緒に収まるよう、1 回を 30 KiB と受け口の 256 件に分ける", () => {
  const chunks = chunksOf(Arr.range(FIRST, MANY), bytes);

  expect(Arr.flatten(chunks)).toStrictEqual(Arr.range(FIRST, MANY));
  expect(
    pipe(
      chunks,
      Arr.every((chunk) => chunk.length <= PER_REQUEST),
    ),
  ).toBe(true);
});

test("1 件だけで大きすぎるものは分けずにそのまま送る", () => {
  expect(chunksOf(ONE, () => Number.MAX_SAFE_INTEGER)).toStrictEqual([ONE]);
});

/** @hime5 plover.browser-export.test.bodies */
type Bodies = readonly unknown[];

/** @hime5 plover.browser-export.test.sent */
type Sent = MutableRef.MutableRef<readonly Bodies[]>;

const unanswered = (sent: Sent): LogRecordExporter => ({
  export: (records): void => {
    const bodies = pipe(
      records,
      Arr.map(({ body }) => body),
    );
    MutableRef.update(sent, Arr.append(bodies));
  },
  forceFlush: () => Effect.runPromise(Effect.never),
  shutdown: () => Promise.resolve(),
});

/** @hime5 plover.browser-export.test.page */
type Page = Readonly<{ processor: BatchLogRecordProcessor; provider: LoggerProvider }>;

const opened = (sent: Sent): Page => {
  const exporter = sent.pipe(unanswered, handedOverLogs);
  const processor = new BatchLogRecordProcessor({ exporter, scheduledDelayMillis: 1 });
  return { processor, provider: new LoggerProvider({ processors: [processor] }) };
};

const written =
  ({ provider }: Page) =>
  (body: string): Effect.Effect<void> =>
    Effect.sync(() => {
      provider.getLogger("test").emit({ body });
    });

const hidden = ({ processor }: Page): Effect.Effect<void> =>
  Effect.promise(() => processor.forceFlush()).pipe(
    Effect.timeoutOption("50 millis"),
    Effect.asVoid,
  );

/** @hime5 plover.browser-export.test.large */
const LARGE = Str.repeat(ITEM_BYTES * MANY)("x");

const left = (page: Page): Effect.Effect<void> =>
  Effect.gen(function* leaves() {
    const write = written(page);
    yield* write("timer");
    yield* Effect.sleep("20 millis");
    yield* write("pagehide");
    yield* hidden(page);
    yield* write("visibilitychange");
    yield* write(LARGE);
    yield* hidden(page);
  });

test("前の送信の返事が来ないうちに書いたログも、大きなログも、ページが隠れるたびにその場で送り出す", () =>
  Effect.gen(function* leaves() {
    const sent: Sent = MutableRef.make<readonly Bodies[]>([]);
    yield* sent.pipe(opened, left);

    expect(MutableRef.get(sent)).toStrictEqual([
      ["timer"],
      ["pagehide"],
      ["visibilitychange"],
      [LARGE],
    ]);
  }).pipe(Effect.runPromise));

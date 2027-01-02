import { Array as Arr, Effect, Option, pipe } from "effect";
import { OtlpResource } from "effect/observability";
import type { OtlpTracer } from "effect/observability";

import { service } from "#/remotes/index.ts";

import { environmentAttributes } from "./environment.ts";
import { jsonText } from "./json-text.ts";
import { isKeptSpan, keptLog, suppressedOf } from "./kept-signals.ts";
import type { Page } from "./kept-signals.ts";
import { keyValuesOf, recordOf } from "./log-record.ts";
import type { Emit, LogRecord } from "./log-record.ts";
import { pageTracer } from "./page-tracer.ts";
import type { PageTracer } from "./page-tracer.ts";
import { senderOf } from "./sender.ts";
import type { Post } from "./sender.ts";

/** @hime5 plover.signals.resource */
const RESOURCE = OtlpResource.make({ serviceName: service });

/** @hime5 plover.signals.delays */
const DELAYS = { logs: "1 second", spans: "5 seconds" } as const;

/** @hime5 plover.signals.scoped-record */
type ScopedRecord = Readonly<{ scope: string; record: LogRecord }>;

/**
 * @hime5 plover.signals.posts
 * @internal
 */
export type Posts = Readonly<{ traces: Post; logs: Post }>;

/**
 * @hime5 plover.signals.signals
 * @internal
 */
export interface Signals extends PageTracer {
  readonly emit: Emit;
  readonly log: (record: LogRecord) => void;
  readonly flush: () => void;
}

const encodedLogs = (records: Arr.NonEmptyReadonlyArray<ScopedRecord>): string => {
  const scopeLogs = pipe(
    records,
    Arr.groupWith((left, right) => left.scope === right.scope),
    Arr.map((group) => ({
      scope: { name: Arr.headNonEmpty(group).scope },
      logRecords: pipe(
        group,
        Arr.map(({ record }) => record),
      ),
    })),
  );
  return jsonText({ resourceLogs: [{ resource: RESOURCE, scopeLogs }] });
};

const encodedSpans = (spans: readonly OtlpTracer.OtlpSpan[]): string =>
  jsonText({
    resourceSpans: [{ resource: RESOURCE, scopeSpans: [{ scope: { name: "effect" }, spans }] }],
  });

/** @internal */
export const signalsOf = Effect.fnUntraced(function* signals(
  page: Page,
  posts: Posts,
): Effect.fn.Return<Signals> {
  const logs = yield* senderOf({ encode: encodedLogs, post: posts.logs, delay: DELAYS.logs });
  const spans = yield* senderOf({ encode: encodedSpans, post: posts.traces, delay: DELAYS.spans });
  const kept = keptLog(page);
  const written = (scope: string, record: LogRecord): void => {
    const attributes = [
      ...record.attributes,
      ...keyValuesOf(environmentAttributes(globalThis.window)),
    ];
    Option.map(kept({ ...record, attributes }), (sent) => {
      logs.push({ scope, record: sent });
    });
  };
  const emit: Emit = (event) => {
    written("plover", recordOf(event, performance.now()));
  };
  const tracing = yield* pageTracer((span) => {
    if (isKeptSpan(page, span)) {
      spans.push(span);
    }
  });
  return {
    ...tracing,
    emit,
    log: (record): void => {
      written("effect", record);
    },
    flush: (): void => {
      for (const event of suppressedOf(page)) {
        emit(event);
      }
      logs.flush();
      spans.flush();
    },
  };
});

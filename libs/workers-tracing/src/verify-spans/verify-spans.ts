import { Array as Arr, Clock, Effect, Option, Schema, pipe } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";

import { spansMarkedWith, spansOfService, spansOfTraces } from "#/query-telemetry/index.ts";
import type { Query } from "#/query-telemetry/index.ts";
import {
  TRACE_VERIFY_HEADER,
  markedAt,
  missingOf,
  traceIdsOf,
  traceOf,
  verifyMarkerAt,
} from "#/span/index.ts";
import type { ReceivedSpan } from "#/span/index.ts";

const taggedError = Schema.TaggedError;

export class MissingSpans extends taggedError<MissingSpans, { readonly brand: unique symbol }>()(
  "MissingSpans",
  { missing: Schema.Array(Schema.String), isCut: Schema.Boolean, message: Schema.String },
) {}

/** @hime5 workers-tracing.verify-spans.marked-target */
interface MarkedTarget {
  readonly url: string;
  readonly marker: string;
}

const dedupeSpans = (spans: readonly ReceivedSpan[]): readonly ReceivedSpan[] => {
  const seen = new Set<string>();
  return pipe(
    spans,
    Arr.filter((span) => {
      const key = `${span.traceId}\0${span.spanId}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    }),
  );
};

const query = Effect.fn(function* query(options: Query, marked: Option.Option<MarkedTarget>) {
  const initial = yield* spansOfService(options);
  if (Option.isNone(marked)) {
    return initial;
  }
  const { url, marker } = marked.value;
  const found = yield* spansMarkedWith(options, marker);
  const matched = traceOf(url, marker)([...initial.spans, ...found.spans]);
  if (!Arr.isReadonlyArrayNonEmpty(matched)) {
    return { spans: matched, isCut: initial.isCut || found.isCut };
  }
  const { spans, isCut } = yield* spansOfTraces(options, traceIdsOf(matched));
  return { spans: dedupeSpans([...spans, ...matched]), isCut };
});

/** @hime5 workers-tracing.verify-spans.select */
type Select = (spans: readonly ReceivedSpan[]) => readonly ReceivedSpan[];

/** @hime5 workers-tracing.verify-spans.sent */
export type Sent = Readonly<{
  select: Select;
  since: Option.Option<number>;
  marked: Option.Option<MarkedTarget>;
}>;

/** @hime5 workers-tracing.verify-spans.nothing-sent */
export const NOTHING_SENT: Sent = {
  select: (spans) => spans,
  since: Option.none(),
  marked: Option.none(),
};

/** @internal */
export const send = Effect.fn(function* send(url: string) {
  const sentAt = yield* Clock.currentTimeMillis;
  const markedUrl = markedAt(sentAt)(url);
  const marker = verifyMarkerAt(sentAt);
  yield* HttpClientRequest.get(markedUrl).pipe(
    HttpClientRequest.setHeader(TRACE_VERIFY_HEADER, marker),
    HttpClient.execute,
  );
  return {
    select: traceOf(markedUrl, marker),
    since: Option.some(sentAt),
    marked: Option.some({ url: markedUrl, marker }),
  } satisfies Sent;
});

/** @internal */
export const check = Effect.fn(function* check(
  options: Omit<Query, "since">,
  { select, since, marked }: Sent,
  expected: readonly string[],
) {
  const answer = yield* query({ ...options, since }, marked);
  const spans = select(answer.spans);
  const missing = missingOf(expected)(spans);
  if (Arr.isReadonlyArrayNonEmpty(missing)) {
    return yield* MissingSpans.make({
      missing,
      isCut: answer.isCut,
      message: `Missing spans: ${Arr.join(missing, ", ")}`,
    });
  }
  return { spans, isCut: answer.isCut };
});

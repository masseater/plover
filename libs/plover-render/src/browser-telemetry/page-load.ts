import { Array as Arr, Effect, Exit, MutableRef, Option, Schedule, pipe } from "effect";
import { Headers, HttpTraceContext } from "effect/http";
import type { AnySpan, Span, Tracer } from "effect/Tracer";

import type { Instrument } from "./instrument.ts";
import { nanosOf } from "./log-record.ts";
import { navigationAttributes } from "./navigation-timing.ts";
import { sanitizedUrl } from "./sanitized-url.ts";
import { startSpan } from "./start-span.ts";
import { whenLoaded } from "./when-loaded.ts";

/** @hime5 plover.page-load.retries */
const RETRIES = 5;

/** @hime5 plover.page-load.not-yet */
const NOT_YET = 0;

const isNavigation = (entry: PerformanceEntry): entry is PerformanceNavigationTiming =>
  entry instanceof PerformanceNavigationTiming;

const navigationEntry = (): Option.Option<PerformanceNavigationTiming> =>
  pipe(performance.getEntriesByType("navigation"), Arr.filter(isNavigation), Arr.last);

const callerSpan = (): Option.Option<AnySpan> =>
  pipe(
    Option.fromNullishOr(document.querySelector('meta[name="traceparent" i]')),
    Option.flatMap((meta) => Option.fromNullishOr(meta.getAttribute("content"))),
    Option.flatMap((traceparent) => HttpTraceContext.w3c(Headers.fromInput({ traceparent }))),
  );

const loadSpan = (tracer: Tracer, entry: PerformanceNavigationTiming): Span =>
  startSpan(tracer, {
    name: "documentLoad",
    kind: "internal",
    parent: callerSpan(),
    at: entry.fetchStart,
    attributes: { "url.full": sanitizedUrl(entry.name) },
  });

const loadEnd = ({ loadEventEnd, loadEventStart }: PerformanceNavigationTiming): number =>
  Math.max(loadEventEnd, loadEventStart);

/** @hime5 plover.page-load.settled-entry */
const settledEntry = Effect.sync(navigationEntry).pipe(
  Effect.repeat({
    until: Option.exists(({ loadEventEnd }) => loadEventEnd > NOT_YET),
    schedule: Schedule.spaced("50 millis"),
    times: RETRIES,
  }),
);

/** @internal */
export const pageLoad: Instrument = ({ emit, tracer, windows, signal }) => {
  const recorded = MutableRef.make(false);
  const record = (entry: PerformanceNavigationTiming, span: Option.Option<Span>): void => {
    if (MutableRef.getAndSet(recorded, true)) {
      return;
    }
    emit({
      eventName: "browser.navigation_timing",
      at: entry.startTime,
      span,
      attributes: navigationAttributes(entry),
    });
  };
  const loading = (entry: PerformanceNavigationTiming, span: Span): void => {
    windows.add({ url: Option.none(), from: entry.fetchStart, to: loadEnd(entry), span });
  };
  const settled = (span: Span): Effect.Effect<void> =>
    Effect.gen(function* settle() {
      const found = yield* settledEntry;
      if (Option.isSome(found)) {
        loading(found.value, span);
        span.end(nanosOf(loadEnd(found.value)), Exit.void);
        record(found.value, Option.some(span));
      }
    });
  const loaded = (): void => {
    Option.map(navigationEntry(), (entry) => {
      const span = loadSpan(tracer, entry);
      loading(entry, span);
      Effect.runFork(settled(span), { signal });
    });
  };
  const left = (): void => {
    Option.map(navigationEntry(), (entry) => {
      record(entry, Option.none());
    });
  };
  globalThis.addEventListener("pagehide", left, { signal });
  whenLoaded(loaded, signal);
};

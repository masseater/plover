import { Array as Arr, Effect, Exit, MutableRef, Option, Schedule, pipe } from "effect";
import { Headers, HttpTraceContext } from "effect/http";
import type { AnySpan, Span } from "effect/Tracer";

import type { Instrument, Instrumented } from "#/browser-telemetry/instruments/instrument.ts";
import { sanitizedUrl } from "#/browser-telemetry/instruments/sanitized-url.ts";
import { nanosOf } from "#/browser-telemetry/log-record.ts";
import { startSpan } from "#/browser-telemetry/start-span.ts";

import { navigationAttributes } from "./navigation-timing.ts";
import { whenLoaded } from "./when-loaded.ts";

/** @hime5 plover.page-load.retries */
const RETRIES = 5;

/** @hime5 plover.page-load.not-yet */
const NOT_YET = 0;

const isNavigation = (entry: PerformanceEntry): entry is PerformanceNavigationTiming =>
  entry instanceof PerformanceNavigationTiming;

const navigationEntry = ({ performance }: Window): Option.Option<PerformanceNavigationTiming> =>
  pipe(performance.getEntriesByType("navigation"), Arr.filter(isNavigation), Arr.last);

const callerSpan = (document: Document): Option.Option<AnySpan> =>
  pipe(
    Option.fromNullishOr(document.querySelector('meta[name="traceparent" i]')),
    Option.flatMap((meta) => Option.fromNullishOr(meta.getAttribute("content"))),
    Option.flatMap((traceparent) => HttpTraceContext.w3c(Headers.fromInput({ traceparent }))),
  );

const loadSpan = ({ tracer, view }: Instrumented, entry: PerformanceNavigationTiming): Span =>
  startSpan(tracer, {
    name: "documentLoad",
    kind: "internal",
    parent: callerSpan(view.document),
    at: entry.fetchStart,
    attributes: { "url.full": sanitizedUrl(entry.name) },
  });

const loadEnd = ({ loadEventEnd, loadEventStart }: PerformanceNavigationTiming): number =>
  Math.max(loadEventEnd, loadEventStart);

/** @hime5 plover.page-load.settled-entry */
const settledEntry = Effect.sync(() => navigationEntry(globalThis.window)).pipe(
  Effect.repeat({
    until: Option.exists(({ loadEventEnd }) => loadEventEnd > NOT_YET),
    schedule: Schedule.spaced("50 millis"),
    times: RETRIES,
  }),
);

/** @internal */
export const pageLoad: Instrument = (page) => {
  const { emit, windows, signal } = page;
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
  const settled = Effect.fnUntraced(function* settled(span: Span): Effect.fn.Return<void> {
    const found = yield* settledEntry;
    if (Option.isSome(found)) {
      loading(found.value, span);
      span.end(nanosOf(loadEnd(found.value)), Exit.void);
      record(found.value, Option.some(span));
    }
  });
  const loaded = Effect.sync(() => {
    Option.map(navigationEntry(page.view), (entry) => {
      const span = loadSpan(page, entry);
      loading(entry, span);
      Effect.runFork(settled(span), { signal });
    });
  });
  const left = (): void => {
    Option.map(navigationEntry(page.view), (entry) => {
      record(entry, Option.none());
    });
  };
  return Effect.sync(() => {
    globalThis.addEventListener("pagehide", left, { signal });
  }).pipe(Effect.andThen(whenLoaded(loaded, signal)));
};

import { Array as Arr, Effect, MutableRef } from "effect";

import type { Instrument, Instrumented } from "#/browser-telemetry/instruments/instrument.ts";
import { fieldsOf, named, observed } from "#/browser-telemetry/instruments/performance-entries.ts";
import { rayOfEntry } from "#/browser-telemetry/instruments/ray-id.ts";

import { whenLoaded } from "./when-loaded.ts";

/**
 * @hime5 plover.resource-timing.prefix
 * @internal
 */
export const RESOURCE_PREFIX = "browser.resource_timing.";

/**
 * @hime5 plover.resource-timing.fetched-fields
 * @internal
 */
export const FETCHED_FIELDS = [
  "duration",
  "fetchStart",
  "domainLookupStart",
  "domainLookupEnd",
  "connectStart",
  "connectEnd",
  "secureConnectionStart",
  "requestStart",
  "responseStart",
  "responseEnd",
  "transferSize",
  "encodedBodySize",
  "decodedBodySize",
];

/** @hime5 plover.resource-timing.resource-fields */
const RESOURCE_FIELDS = [
  ...FETCHED_FIELDS,
  "initiatorType",
  "redirectStart",
  "redirectEnd",
  "workerStart",
  "nextHopProtocol",
  "renderBlockingStatus",
];

/** @hime5 plover.resource-timing.batch */
const BATCH = 50;

/** @hime5 plover.resource-timing.latest-milliseconds */
const LATEST_MILLISECONDS = 1000;

/** @hime5 plover.resource-timing.idle */
const idle: Effect.Effect<void> = Effect.suspend(() => {
  if (!("requestIdleCallback" in globalThis)) {
    return Effect.sleep("1 millis");
  }
  return Effect.callback((resume) => {
    globalThis.requestIdleCallback(
      () => {
        resume(Effect.void);
      },
      { timeout: LATEST_MILLISECONDS },
    );
  });
});

/** @hime5 plover.resource-timing.entries */
type Entries = readonly PerformanceResourceTiming[];

const isResource = (entry: PerformanceEntry): entry is PerformanceResourceTiming =>
  entry instanceof PerformanceResourceTiming;

const writerOf =
  ({ emit, windows }: Instrumented) =>
  (entries: Entries): void => {
    for (const entry of entries) {
      emit({
        eventName: "browser.resource_timing",
        at: entry.startTime,
        span: windows.spanOf(entry),
        attributes: {
          "url.full": entry.name,
          ...named(RESOURCE_PREFIX, fieldsOf(entry), RESOURCE_FIELDS),
          ...rayOfEntry(entry),
        },
      });
    }
  };

/** @internal */
export const resourceTiming: Instrument = (page) =>
  Effect.suspend(() => {
    const { isExport, signal } = page;
    const written = writerOf(page);
    const queued = MutableRef.make<Entries>([]);
    const draining = MutableRef.make(false);
    const batch = Effect.sync(() => {
      const [now, later] = Arr.splitAt(MutableRef.get(queued), BATCH);
      MutableRef.set(queued, later);
      written(now);
      MutableRef.set(draining, Arr.isReadonlyArrayNonEmpty(later));
      return MutableRef.get(draining);
    });
    const drained = idle.pipe(Effect.andThen(batch), Effect.repeat({ while: (more) => more }));
    const flushed = (): void => {
      if (document.visibilityState === "hidden") {
        const left = MutableRef.get(queued);
        MutableRef.set(queued, []);
        written(left);
      }
    };
    const begun = observed("resource", signal, (entry) => {
      if (isResource(entry) && !isExport(entry.name)) {
        MutableRef.update(queued, Arr.append(entry));
        if (!MutableRef.getAndSet(draining, true)) {
          Effect.runFork(drained);
        }
      }
    });
    document.addEventListener("visibilitychange", flushed, { signal });
    return whenLoaded(begun, signal);
  });

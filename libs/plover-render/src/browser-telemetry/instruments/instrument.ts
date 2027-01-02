import type { Effect, Option } from "effect";
import type { AnySpan, Tracer } from "effect/Tracer";

import type { Emit } from "#/browser-telemetry/log-record.ts";
import type { SpanWindows } from "#/browser-telemetry/span-windows.ts";

/**
 * @hime5 plover.instrument.instrumented
 * @internal
 */
export interface Instrumented {
  readonly emit: Emit;
  readonly tracer: Tracer;
  readonly activeSpan: () => Option.Option<AnySpan>;
  readonly windows: SpanWindows;
  readonly isExport: (url: string) => boolean;
  readonly isTracedByEffect: (url: string) => boolean;
  readonly original: typeof globalThis.fetch;
  readonly signal: AbortSignal;
  readonly view: Window;
}

/**
 * @hime5 plover.instrument.instrument
 * @internal
 */
export type Instrument = (page: Instrumented) => Effect.Effect<void>;

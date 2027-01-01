import { MutableRef, Option } from "effect";
import { OtlpTracer } from "effect/observability";
import { make } from "effect/Tracer";
import type { AnySpan, Tracer } from "effect/Tracer";

import { environmentAttributes } from "./environment.ts";
import { attributed } from "./start-span.ts";

/**
 * @hime5 plover.page-tracer.page-tracer
 * @internal
 */
export interface PageTracer {
  readonly tracer: Tracer;
  readonly activeSpan: () => Option.Option<AnySpan>;
}

/** @internal */
export const pageTracer = (onEnd: (span: OtlpTracer.OtlpSpan) => void): PageTracer => {
  const exporting = OtlpTracer.makeWith({ onEnd });
  const active = MutableRef.make(Option.none<AnySpan>());
  const tracer = make({
    span: (options) => {
      const span = exporting.span(options);
      attributed(span, environmentAttributes());
      return span;
    },
    context: (primitive, fiber) => {
      const outer = MutableRef.getAndSet(active, Option.fromUndefinedOr(fiber.cache.span));
      try {
        return primitive["~effect/Effect/evaluate"](fiber);
      } finally {
        MutableRef.set(active, outer);
      }
    },
  });
  return { tracer, activeSpan: () => MutableRef.get(active) };
};

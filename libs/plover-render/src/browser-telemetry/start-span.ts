import { Context, Option, Predicate, Record as Rec } from "effect";
import type { AnySpan, Span, SpanKind, Tracer } from "effect/Tracer";

import { nanosOf } from "./log-record.ts";
import type { Attributes } from "./log-record.ts";

/** @hime5 plover.start-span.starting */
interface Starting {
  readonly name: string;
  readonly kind: SpanKind;
  readonly parent: Option.Option<AnySpan>;
  readonly at: number;
  readonly attributes: Attributes;
}

/** @internal */
export const attributed = (span: Span, attributes: Attributes): Span => {
  for (const [key, value] of Rec.toEntries(attributes)) {
    if (Predicate.isNotUndefined(value)) {
      span.attribute(key, value);
    }
  }
  return span;
};

/** @internal */
export const startSpan = (
  tracer: Tracer,
  { name, kind, parent, at, attributes }: Starting,
): Span => {
  const span = tracer.span({
    name,
    kind,
    parent,
    startTime: nanosOf(at),
    annotations: Context.empty(),
    links: [],
    root: Option.isNone(parent),
    sampled: true,
  });
  return attributed(span, attributes);
};

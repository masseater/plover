import { Array as Arr, Option, Record as Rec, Schema, pipe } from "effect";

import { anyValue } from "./normalize.ts";

/** @hime5 workers-otel.otlp.any-value */
export const AnyValue = Schema.Record(Schema.String, Schema.mutableKey(Schema.MutableJson));

/** @hime5 workers-otel.otlp.key-value */
const KeyValue = Schema.Struct({ key: Schema.String, value: AnyValue });

/** @hime5 workers-otel.otlp.attributes */
export const Attributes = KeyValue.pipe(Schema.Array, Schema.optional);

/** @hime5 workers-otel.otlp.resource */
export const Resource = Schema.Struct({ attributes: Attributes });

/** @hime5 workers-otel.otlp.scope */
export const Scope = Schema.Struct({ name: Schema.optional(Schema.String) });

/** @hime5 workers-otel.otlp.unix-nano */
export const UnixNano = Schema.Union([Schema.String, Schema.Finite]);

export const flatten = (attributes: typeof Attributes.Type): Readonly<Record<string, unknown>> =>
  Rec.fromEntries(
    pipe(
      attributes ?? [],
      Arr.map(({ key, value }) => [key, anyValue(value)] as const),
    ),
  );

export const serviceOf = (resource: typeof Resource.Type | undefined): unknown =>
  pipe(
    Option.fromNullishOr(resource),
    Option.map(({ attributes }) => flatten(attributes)["service.name"]),
    Option.getOrUndefined,
  );

export const scopeNameOf = (scope: typeof Scope.Type | undefined): string | undefined =>
  pipe(
    Option.fromNullishOr(scope),
    Option.flatMap(({ name }) => Option.fromNullishOr(name)),
    Option.getOrUndefined,
  );

import type { outcomeOf } from "@r_masseater/injection-bisect";
import { linesSchema } from "@r_masseater/plover";
import { Schema } from "effect";

/** @internal */
export type Region = Extract<
  Parameters<typeof outcomeOf>[0],
  { readonly status: "injected" }
>["regions"][number];

/** @hime5 injection-bisect-demo.event.span */
const SPAN = { start: Schema.Finite, end: Schema.Finite };

/** @hime5 injection-bisect-demo.event.probe */
const PROBE = {
  ...SPAN,
  probability: Schema.Finite,
  cost: Schema.Finite,
  model: Schema.String,
  inputTokens: Schema.Finite,
  depth: Schema.Finite,
  millis: Schema.Finite,
};

/** @hime5 injection-bisect-demo.event.probe-schema */
const ProbeSchema = Schema.Struct(PROBE);

/** @hime5 injection-bisect-demo.event.longest-name */
const LONGEST_NAME = 70_000;

/**
 * @hime5 injection-bisect-demo.event.unreadable-schema
 * @stability experimental
 */
export const UnreadableSchema = Schema.Struct({
  name: linesSchema({ max: LONGEST_NAME, allowBlank: true }),
  reason: linesSchema({ max: LONGEST_NAME, allowBlank: true }),
});

/** @stability experimental */
export type Unreadable = typeof UnreadableSchema.Type;

/**
 * @hime5 injection-bisect-demo.event.read-document
 * @stability experimental
 */
export const ReadDocumentSchema = Schema.Struct({
  text: Schema.String,
  format: Schema.String,
  unreadable: Schema.Array(UnreadableSchema),
});

/** @stability experimental */
export type ReadDocument = typeof ReadDocumentSchema.Type;

/** @hime5 injection-bisect-demo.event.unreadable */
const unreadable = UnreadableSchema.pipe(Schema.Array, Schema.optionalKey);

/** @hime5 injection-bisect-demo.event.region-schema */
const RegionSchema = Schema.Struct({
  ...SPAN,
  probability: Schema.Finite,
}) satisfies Schema.Codec<Region>;

/** @hime5 injection-bisect-demo.event.detection-schema */
const DetectionSchema = Schema.Union([
  Schema.Struct({
    status: Schema.Literal("clean"),
    probability: Schema.Finite,
    probes: Schema.Array(ProbeSchema),
    unreadable,
  }),
  Schema.Struct({
    status: Schema.Literal("injected"),
    probability: Schema.Finite,
    regions: Schema.Array(RegionSchema),
    probes: Schema.Array(ProbeSchema),
    unreadable,
  }),
]);

/** @hime5 injection-bisect-demo.event.at */
const at = Schema.Finite;

/**
 * @hime5 injection-bisect-demo.event.inspect-event-schema
 * @stability experimental
 */
export const InspectEventSchema = Schema.Union([
  Schema.Struct({ type: Schema.Literal("planned"), sentences: Schema.Finite, at }),
  Schema.Struct({
    type: Schema.Literal("asked"),
    id: Schema.Finite,
    depth: Schema.Finite,
    ...SPAN,
    at,
  }),
  Schema.Struct({ type: Schema.Literal("answered"), id: Schema.Finite, ...PROBE, at }),
  Schema.Struct({ type: Schema.Literal("done"), detection: DetectionSchema, at }),
  Schema.Struct({ type: Schema.Literal("failed"), reason: Schema.String, at }),
]);

export type InspectEvent = typeof InspectEventSchema.Type;

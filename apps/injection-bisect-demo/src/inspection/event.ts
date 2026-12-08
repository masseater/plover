import type { Region } from "@r_masseater/injection-bisect";
import { Schema } from "effect";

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

const ProbeSchema = Schema.Struct(PROBE);

/** @stability experimental */
export const UnreadableSchema = Schema.Struct({ name: Schema.String, reason: Schema.String });

const unreadable = UnreadableSchema.pipe(Schema.Array, Schema.optionalKey);

const RegionSchema = Schema.Struct({
  ...SPAN,
  probability: Schema.Finite,
}) satisfies Schema.Codec<Region>;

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

const at = Schema.Finite;

/** @stability experimental */
export const InspectEventSchema = Schema.Union([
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

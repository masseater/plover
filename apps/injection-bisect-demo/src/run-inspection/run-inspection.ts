import { publicAccess, commandService } from "@r_masseater/plover";
import { Effect, Redacted, Schema, Stream } from "effect";

import { InspectEventSchema, UnreadableSchema } from "#/inspection/index.ts";

/** @stability experimental */
export class RunInspection extends commandService<RunInspection>()({
  impact: "reversible",
  invalidates: () => [],
  access: publicAccess(),
  args: {
    text: Schema.String,
    apiKey: Schema.Redacted(Schema.String),
    model: Schema.String,
    format: Schema.String,
    unreadable: Schema.Array(UnreadableSchema),
  },
  success: InspectEventSchema,
  stream: true,
  mode: "switch",
}) {}

/**
 * @hime5 injection-bisect-demo.run-inspection.run-inspection-live
 * @stability experimental
 */
export const runInspectionLive = RunInspection.toLayer(({ apiKey, ...request }) =>
  Stream.unwrap(
    Effect.all(
      [
        Effect.promise(() => import("./inspect-events.ts")),
        Effect.promise(() => import("./open-router.ts")),
      ],
      { concurrency: "unbounded" },
    ).pipe(
      Effect.map(([{ inspectEvents }, judging]) =>
        inspectEvents({ ...request, apiKey: Redacted.value(apiKey) }, judging),
      ),
    ),
  ),
);

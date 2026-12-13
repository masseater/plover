import { Redacted, Schema } from "effect";
import { Command } from "effect/ui";

import { InspectEventSchema, UnreadableSchema, inspectEvents } from "#/inspection/index.ts";

/** @stability experimental */
export class RunInspection extends Command.Service<RunInspection>()(
  "run-inspection/RunInspection",
  {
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
  },
) {}

/**
 * @hime5 injection-bisect-demo.run-inspection.run-inspection-live
 * @stability experimental
 */
export const runInspectionLive = RunInspection.toLayer(({ apiKey, ...request }) =>
  inspectEvents({ ...request, apiKey: Redacted.value(apiKey) }),
);

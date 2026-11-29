import { Command } from "@effect/ui";
import { Redacted, Schema } from "effect";

import {
  InspectEventSchema,
  UnreadableSchema,
  inspectEvents,
} from "#/entities/inspection/index.ts";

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
) {
  public static readonly live = this.toLayer(({ apiKey, ...request }) =>
    inspectEvents({ ...request, apiKey: Redacted.value(apiKey) }),
  );
}

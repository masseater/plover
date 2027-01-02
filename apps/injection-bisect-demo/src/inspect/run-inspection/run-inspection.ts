import {
  classified,
  commandService,
  lineSchema,
  linesSchema,
  publicAccess,
} from "@r_masseater/plover";
import { Effect, Redacted, Schema, Stream } from "effect";

import { InspectEventSchema, MAX_CHARS, UnreadableSchema } from "#/inspect/inspection/index.ts";

/** @stability experimental */
export class RunInspection extends commandService<RunInspection>()({
  impact: "reversible",
  invalidates: () => [],
  optimistic: false,
  notice: { success: "none" },
  access: publicAccess(),
  args: {
    text: linesSchema({ max: MAX_CHARS, allowBlank: true }).pipe(classified("pii")),
    apiKey: lineSchema({ max: 500, allowBlank: true }).pipe(Schema.Redacted, classified("secret")),
    model: lineSchema({ max: 200 }),
    format: lineSchema({ max: 200, allowBlank: true }),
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

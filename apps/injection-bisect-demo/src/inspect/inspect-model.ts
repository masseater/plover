import { defaultModel } from "@r_masseater/injection-bisect";
import { Option, Schema } from "effect";
import { UiSchema } from "effect/ui";

import { EXAMPLES, InspectEventSchema, Opening, traceOf } from "#/inspection/index.ts";
import { Opened } from "#/open-file/index.ts";

/** @hime5 injection-bisect-demo.inspect-model.non-blank */
const NON_BLANK = /\S/u;

/**
 * @hime5 injection-bisect-demo.inspect-model.any-format
 * @stability experimental
 */
export const ANY_FORMAT = "auto";

const [FIRST_EXAMPLE] = EXAMPLES;

/** @hime5 injection-bisect-demo.inspect-model.run-schema */
const RunSchema = Schema.Struct({
  text: Schema.String,
  model: Schema.String,
  format: Schema.String,
  events: Schema.Array(InspectEventSchema),
});

/**
 * @hime5 injection-bisect-demo.inspect-model.inspect-model
 * @stability experimental
 */
export const InspectModel = Schema.Struct({
  text: Schema.String,
  model: Schema.String,
  format: Schema.String,
  opening: Opening,
  run: Schema.Option(RunSchema),
  focus: Schema.Option(Schema.Finite),
});

/** @stability experimental */
export type InspectState = typeof InspectModel.Type;

/** @stability experimental */
export type RunState = typeof RunSchema.Type;

/**
 * @hime5 injection-bisect-demo.inspect-model.inspect-message
 * @stability experimental
 */
export const InspectMessage = UiSchema.TaggedEnum({
  EditedText: { text: Schema.String },
  ChangedModel: { model: Schema.String },
  ChangedFormat: { format: Schema.String },
  PickedExample: { name: Schema.String },
  ChoseFiles: { files: Schema.Array(Schema.instanceOf(File)) },
  OpenedFile: { opened: Opened },
  ClickedRun: { apiKey: Schema.Redacted(Schema.String) },
  GotEvent: { event: InspectEventSchema },
  FocusedProbe: { id: Schema.Finite },
  LeftProbe: {},
});

/** @stability experimental */
export type InspectMsg = typeof InspectMessage.Type;

/**
 * @hime5 injection-bisect-demo.inspect-model.initial
 * @stability experimental
 */
export const INITIAL: InspectState = {
  text: FIRST_EXAMPLE.text,
  model: defaultModel(),
  format: ANY_FORMAT,
  opening: Opening.Idle(),
  run: Option.none(),
  focus: Option.none(),
};

/** @stability experimental */
export const isRunning = (run: Option.Option<RunState>): boolean =>
  Option.exists(run, ({ events }) => traceOf(events).phase.status === "running");

/** @stability experimental */
export const isReading = ({ opening }: InspectState, name: string): boolean =>
  Opening.guards.Reading(opening) && opening.name === name;

/** @stability experimental */
export const isReady = ({ run, text, model }: InspectState): boolean =>
  !isRunning(run) && NON_BLANK.test(text) && NON_BLANK.test(model);

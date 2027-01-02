import { MODES, pairedTokens } from "@r_masseater/plover-theme/define-theme";
import { Schema, Struct } from "effect";
import { UiSchema } from "effect/ui";

import { SIDES, SpecPatch } from "#/tuner-setup/index.ts";

/**
 * @internal
 * @hime5 plover-ui.theme-tuner.tuner-message.both-schemes
 */
export const BOTH_SCHEMES = "both";

/**
 * @hime5 plover.theme-tuner.looking
 * @internal
 */
export const Looking = Schema.Struct({
  knobs: Schema.Literals(["basic", "colors", "type"]),
  scheme: Schema.Literals([...MODES, BOTH_SCHEMES]),
  preview: Schema.Literals(["specimen", "pages", "swatches"]),
  page: Schema.String,
  mode: Schema.Literals(MODES),
  token: Schema.Literals(pairedTokens()),
  side: Schema.Literals(SIDES),
});

/** @internal */
export type TunerLooking = typeof Looking.Type;

/**
 * @hime5 plover.theme-tuner.message
 * @internal
 */
export const TunerMessage = UiSchema.TaggedEnum({
  Moved: { patch: SpecPatch },
  Settled: {},
  Chose: { patch: SpecPatch },
  PickedPlan: { plan: Schema.String },
  Undid: {},
  Redid: {},
  Reset: {},
  Looked: { patch: Looking.mapFields(Struct.map(Schema.optionalKey)) },
  Decided: {},
  Answered: { said: Schema.String },
});

/** @internal */
export type TunerMsg = typeof TunerMessage.Type;

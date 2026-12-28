import { MODES, pairedTokens } from "@r_masseater/plover-theme/index.ts";
import { Schema, Struct } from "effect";
import { UiSchema } from "effect/ui";

import { SIDES, SpecPatch } from "./spec.ts";

/**
 * @hime5 plover.theme-tuner.knob-tabs
 * @internal
 */
export const KNOB_TABS = ["basic", "colors", "type"] as const;

/**
 * @hime5 plover.theme-tuner.shown-schemes
 * @internal
 */
export const SHOWN_SCHEMES = [...MODES, "both"] as const;

/**
 * @hime5 plover.theme-tuner.preview-tabs
 * @internal
 */
export const PREVIEW_TABS = ["specimen", "pages", "swatches"] as const;

/**
 * @hime5 plover.theme-tuner.looking
 * @internal
 */
export const Looking = Schema.Struct({
  knobs: Schema.Literals(KNOB_TABS),
  scheme: Schema.Literals(SHOWN_SCHEMES),
  preview: Schema.Literals(PREVIEW_TABS),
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

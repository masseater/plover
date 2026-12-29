import { Schema } from "effect";

import { Spec } from "#/tuner-setup/index.ts";

import { Looking } from "./tuner-message.ts";

/** @hime5 plover.theme-tuner.settled */
const Settled = Schema.Struct({ spec: Spec, plan: Schema.String });

/** @internal */
export type SettledSpec = typeof Settled.Type;

/**
 * @hime5 plover.theme-tuner.model
 * @internal
 */
export const TunerModel = Schema.Struct({
  spec: Spec,
  settled: Settled,
  past: Schema.Array(Settled),
  future: Schema.Array(Settled),
  plan: Schema.String,
  looking: Looking,
  said: Schema.String,
});

/** @internal */
export type TunerState = typeof TunerModel.Type;

/**
 * @hime5 plover.theme-tuner.plover-plan
 * @internal
 */
export const PLOVER_PLAN = "plover";

/**
 * @hime5 plover.theme-tuner.current-plan
 * @internal
 */
export const CURRENT_PLAN = "current";

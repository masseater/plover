import { MODES } from "@r_masseater/plover-theme/define-theme";
import { Array as Arr, Option } from "effect";
import { Component } from "effect/ui";
import { Html } from "effect/ui/html";

import { Setup, defaultSpec, pickOf, specOf } from "#/tuner-setup/index.ts";
import type { TunedSpec, TunerSetup } from "#/tuner-setup/index.ts";

import { DecideTheme, deciding } from "./deciding.ts";
import { tunerMessages } from "./messages.ts";
import { CURRENT_PLAN, PLOVER_PLAN, TunerModel } from "./model.ts";
import type { SettledSpec, TunerState } from "./model.ts";
import { TunerMessage } from "./tuner-message.ts";
import type { TunerLooking } from "./tuner-message.ts";
import { tunerView } from "./view.ts";

/** @hime5 plover.theme-tuner.one-step */
const ONE_STEP = 1;

const FIRST_MODE = Arr.headNonEmpty(MODES);

/** @hime5 plover.theme-tuner.first-look */
const FIRST_LOOK: TunerLooking = {
  knobs: "basic",
  scheme: FIRST_MODE,
  preview: "specimen",
  page: "",
  mode: FIRST_MODE,
  token: "primary",
  side: "surface",
};

const settledTo = (state: TunerState, settled: SettledSpec): TunerState => ({
  ...state,
  ...settled,
  settled,
  past: Arr.append(state.past, state.settled),
  future: [],
});

const plannedSpec = (setup: TunerSetup, plan: string): TunedSpec => {
  if (plan === PLOVER_PLAN) {
    return defaultSpec();
  }
  return specOf(setup.theme);
};

const undone = (state: TunerState): TunerState =>
  Option.match(Arr.last(state.past), {
    onNone: () => state,
    onSome: (previous) => ({
      ...state,
      ...previous,
      settled: previous,
      past: Arr.dropRight(state.past, ONE_STEP),
      future: Arr.prepend(state.future, state.settled),
    }),
  });

const redone = (state: TunerState): TunerState =>
  Option.match(Arr.head(state.future), {
    onNone: () => state,
    onSome: (next) => ({
      ...state,
      ...next,
      settled: next,
      past: Arr.append(state.past, state.settled),
      future: Arr.drop(state.future, ONE_STEP),
    }),
  });

/** @hime5 plover.theme-tuner.drawn */
const DrawnTuner = Html.component({
  name: "ThemeTuner",
  props: Setup,
  model: TunerModel,
  message: TunerMessage,
}).make({
  init: ({ props }) => {
    const current = specOf(props.theme);
    return {
      spec: current,
      settled: { spec: current, plan: CURRENT_PLAN },
      past: [],
      future: [],
      plan: CURRENT_PLAN,
      looking: FIRST_LOOK,
      said: "",
    };
  },
  update: {
    Moved: (step, { patch }) => ({ ...step.model, spec: { ...step.model.spec, ...patch } }),
    Settled: (step) => settledTo(step.model, { spec: step.model.spec, plan: step.model.plan }),
    Chose: ({ model }, { patch }) =>
      settledTo(model, { spec: { ...model.spec, ...patch }, plan: model.plan }),
    PickedPlan: (step, { plan }) =>
      settledTo(step.model, { spec: plannedSpec(step.props, plan), plan }),
    Reset: (step) => settledTo(step.model, { spec: specOf(step.props.theme), plan: CURRENT_PLAN }),
    Undid: (step) => undone(step.model),
    Redid: (step) => redone(step.model),
    Looked: (step, { patch }) => ({ ...step.model, looking: { ...step.model.looking, ...patch } }),
    Decided: (step) =>
      step
        .evolve({ said: String(tunerMessages.text("sending")) })
        .run(DecideTheme.make({ pick: pickOf(step.model.spec) })),
    Answered: (step, { said }) => step.evolve({ said }),
  },
  view: tunerView,
});

/**
 * @hime5 plover.theme-tuner.tuner
 * @internal
 */
export const ThemeTuner = Component.provide(DrawnTuner, deciding);

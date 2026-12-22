import { Array as Arr, Option, Predicate, pipe } from "effect";
import { Mount } from "effect/ui";
import type { Component, View } from "effect/ui";
import { Html } from "effect/ui/html";

import { TrackArea } from "#/behaviors/index.ts";
import type { AreaPoint } from "#/behaviors/index.ts";
import type { Hsv } from "#/color/index.ts";
import { said, stateless, truth } from "#/flag.ts";
import { ONE } from "#/numbers.ts";
import { ownStyle } from "#/own-style.ts";

import { PickFromScreen } from "./pick-from-screen.ts";
import {
  ColorPickerEvents,
  ColorPickerProps,
  ENGLISH,
  PickerMessage,
  PickerModel,
  isSameColor,
  pureHue,
  rewritten,
  shownColor,
  slid,
  startColor,
  thumbMarks,
  thumbPlace,
  written,
} from "./state.ts";
import type { Channel, Model, Props } from "./state.ts";

type Message = typeof PickerMessage.Type;

type Mounted<Told> = Mount.Issued<Message, never, HTMLElement, Told>;

type Step = Component.Update<Model, Message, typeof ColorPickerEvents.Type, Props>;

const isLocked = ({ disabled = false, readOnly = false }: Props): boolean => disabled || readOnly;

const swatchMarks = (
  props: Props,
  given: string,
): Readonly<{
  type: "button";
  "aria-label": string;
  "aria-pressed": ReturnType<typeof truth>;
}> => ({
  type: "button",
  "aria-label": pipe(
    props.swatches ?? [],
    Arr.findFirst(({ value }) => value === given),
    Option.match({ onNone: () => given, onSome: ({ label }) => label }),
  ),
  "aria-pressed": truth(isSameColor(props, given, props.value ?? "")),
});

const pulling = (props: Props, { saturation, value }: Hsv): Mounted<typeof AreaPoint.Type> =>
  pipe(
    TrackArea({ x: saturation, y: ONE - value, disabled: isLocked(props) }),
    Mount.map((point) => PickerMessage.Pulled({ point })),
  );

const fromScreen = (props: Props): Mounted<string> =>
  pipe(
    PickFromScreen({ disabled: isLocked(props) }),
    Mount.map((value) => PickerMessage.Chose({ value })),
  );

const changing = (step: Step, color: Hsv, settled: boolean): ReturnType<Step["emit"]> =>
  step
    .evolve({ held: color, typed: stateless() })
    .emit(ColorPickerEvents.Changed({ value: written(step.props, color), settled }));

const choosing = (step: Step, text: string): ReturnType<Step["emit"]> => {
  const next = step.evolve({ typed: stateless() });
  return pipe(
    rewritten(step.props, text),
    Option.match({
      onNone: () => next,
      onSome: (value) => next.emit(ColorPickerEvents.Changed({ value, settled: true })),
    }),
  );
};

/** @hime5 dorvelin.color-picker.ranges */
const RANGES = {
  hue: { type: "range", min: "0", max: "360", step: "1" },
  alpha: { type: "range", min: "0", max: "1", step: "0.01" },
} as const;

/** @hime5 dorvelin.color-picker.text-marks */
const TEXT_MARKS = { type: "text", spellcheck: "false" } as const;

/** @hime5 dorvelin.color-picker.face */
interface Face {
  readonly color: Hsv;
  readonly text: string;
  readonly hue: string;
  readonly locked: boolean;
}

const groupMarks = ({
  label,
  disabled,
}: Props): Readonly<{
  role: "group";
  "aria-label": string | undefined;
  "aria-disabled": "true" | undefined;
}> => ({ role: "group", "aria-label": label, "aria-disabled": said(disabled) });

const faceOf = (props: Props, held: Hsv): Face => {
  const color = shownColor(props, held);
  const text = written(props, color);
  return { color, text, hue: pureHue(props, color), locked: isLocked(props) };
};

const sliding =
  (channel: Channel, settled: boolean) =>
  ({ value: amount }: Html.ValuePayload): Message =>
    PickerMessage.Slid({ channel, amount, settled });

/**
 * @hime5 dorvelin.color-picker.headless
 * @internal
 */
export const HeadlessColorPicker = Html.component({
  name: "ColorPicker",
  props: ColorPickerProps,
  model: PickerModel,
  message: PickerMessage,
  events: ColorPickerEvents,
  restore: false,
}).make({
  init: ({ props }) => ({ held: startColor(props), typed: stateless() }),
  update: {
    Pulled: (step, { point: { x, y, phase } }) => {
      const color = shownColor(step.props, step.model.held);
      return changing(step, { ...color, saturation: x, value: ONE - y }, phase === "end");
    },
    Slid: (step, { channel, amount, settled }) => {
      const color = shownColor(step.props, step.model.held);
      return changing(step, slid(color, channel, amount), settled);
    },
    Typed: (step, { text }) => step.evolve({ typed: text }),
    Entered: (step) => {
      const { typed } = step.model;
      if (Predicate.isNull(typed)) {
        return step.model;
      }
      return choosing(step, typed);
    },
    Chose: (step, { value }) => choosing(step, value),
  },
  parts: (part, { held, typed }) => {
    const { props } = part;
    const { value, labels = ENGLISH, name, disabled = false, swatches = [] } = props;
    const { color, text, hue, locked } = faceOf(props, held);
    const range = (channel: Channel): View.Part<"input", []> =>
      part.part("input", (element) =>
        element
          .attrs({ ...RANGES[channel], "aria-label": labels[channel] })
          .value(String(color[channel]))
          .disabled(locked)
          .on("input", sliding(channel, false))
          .on("change", sliding(channel, true)),
      );
    const toned = ownStyle({ "--picker-color": text, "--picker-hue": hue });
    return {
      swatches,
      color: text,
      root: part.part("div", (element) => element.attrs(groupMarks(props)).forward(toned)),
      area: part.part("div", (element) =>
        element.forward(ownStyle({ position: "relative" })).onMount(pulling(props, color)),
      ),
      thumb: part.part("div", (element) =>
        element.attrs(thumbMarks(color, labels.area)).forward(ownStyle(thumbPlace(color))),
      ),
      hue: range("hue"),
      alpha: range("alpha"),
      input: part.part("input", (element) =>
        element
          .attrs({ ...TEXT_MARKS, "aria-label": labels.text })
          .value(typed ?? value ?? "")
          .disabled(disabled)
          .on("input", ({ value: given }) => PickerMessage.Typed({ text: given }))
          .on("change", PickerMessage.Entered()),
      ),
      swatch: part.part("button", (element, given: string) =>
        element
          .attrs(swatchMarks(props, given))
          .forward(ownStyle({ "--swatch": given }))
          .disabled(locked)
          .on("click", PickerMessage.Chose({ value: given })),
      ),
      eyedropper: part.part("button", (element) =>
        element.attr("type", "button").disabled(locked).onMount(fromScreen(props)),
      ),
      field: part.part("input", (element) =>
        element.attrs({ type: "hidden", name }).value(value ?? ""),
      ),
    };
  },
});

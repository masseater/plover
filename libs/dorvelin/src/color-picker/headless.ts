import { Function, Array as Arr, Option, pipe } from "effect";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";

import type { Hsv } from "#/color/index.ts";
import { isLocked } from "#/describe-choices/index.ts";
import { flags, spoken, truth } from "#/flag.ts";
import { ownStyle } from "#/own-style.ts";

import { fromScreen, pulling } from "./mounts.ts";
import {
  CHANNEL,
  ColorPickerEvents,
  ColorPickerProps,
  ENGLISH,
  PickerMessage,
  PickerModel,
  isSameColor,
  pureHue,
  shownColor,
  startColor,
  thumbMarks,
  thumbPlace,
  written,
} from "./state.ts";
import type { AnyChannel, Props } from "./state.ts";
import { choosing, entered, pulled, slidTo } from "./steps.ts";

type Message = typeof PickerMessage.Type;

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

/** @hime5 dorvelin.color-picker.ranges */
const RANGES = {
  hue: { type: "range", min: "0", max: "360", step: "1" },
  alpha: { type: "range", min: "0", max: "1", step: "0.01" },
} as const;

/** @hime5 dorvelin.color-picker.text-marks */
const TEXT_MARKS = { type: "text", spellcheck: truth(false) };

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
}> => ({
  role: "group",
  "aria-label": label,
  ...spoken({ "aria-disabled": disabled }),
});

const faceOf = (props: Props, held: Hsv): Face => {
  const color = shownColor(props, held);
  const text = written(props, color);
  return { color, text, hue: pureHue(props, color), locked: isLocked(props) };
};

const sliding =
  (channel: AnyChannel, settled: boolean) =>
  ({ value: amount }: Html.ValuePayload): Message =>
    PickerMessage.Slid({ channel, amount, settled });

/**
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
  init: ({ props }) => ({
    held: startColor(props),
    typed: Function.constNull(),
    before: Function.constNull(),
  }),
  update: {
    Pulled: (step, { point }) => pulled(step, point),
    Slid: (step, move) => slidTo(step, move),
    Typed: (step, { text }) => step.evolve({ typed: text }),
    Entered: (step) => entered(step),
    Chose: (step, { value }) => choosing(step, value),
  },
  parts: (part, { held, typed }) => {
    const { props } = part;
    const { value, labels = ENGLISH, name, disabled = false, swatches = [] } = props;
    const { color, text, hue, locked } = faceOf(props, held);
    const range = (channel: AnyChannel): View.Part<"input", []> =>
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
      hue: range(CHANNEL.hue),
      alpha: range(CHANNEL.alpha),
      input: part.part("input", (element) =>
        element
          .attrs({ ...TEXT_MARKS, "aria-label": labels.text })
          .value(typed ?? value ?? "")
          .disabled(disabled)
          .attrs(flags({ readonly: props.readOnly }))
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

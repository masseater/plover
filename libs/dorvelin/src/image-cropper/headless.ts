import { Function, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { flags, spoken, truth } from "#/flag.ts";

import {
  CropView,
  ENGLISH,
  ImageCropperEvents,
  ImageCropperProps,
  LEAST,
  MOST,
  changed,
} from "./crop-view.ts";
import type { Props } from "./crop-view.ts";
import { panned, turnedTo } from "./geometry.ts";
import type { AnyCrop } from "./geometry.ts";

/** @hime5 dorvelin.image-cropper.dial-message */
const DialMessage = UiSchema.TaggedEnum({ Told: { event: ImageCropperEvents } });

type Message = typeof DialMessage.Type;

/** @hime5 dorvelin.image-cropper.turns */
const TURNS = { min: "-180", max: "180", step: "1" } as const;

const set = (value: AnyCrop, settled: boolean): Message =>
  DialMessage.Told({ event: changed(value, settled) });

const setting =
  (made: (amount: number) => AnyCrop, settled: boolean) =>
  ({ value }: Html.ValuePayload): Message =>
    set(made(Number(value)), settled);

const rootMarks = ({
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

const zoomRange = ({
  minZoom = LEAST,
  maxZoom = MOST,
  disabled,
}: Props): Readonly<{
  type: "range";
  min: string;
  max: string;
  step: "0.01";
  disabled: "" | undefined;
}> => ({
  type: "range",
  min: String(minZoom),
  max: String(maxZoom),
  step: "0.01",
  ...flags({ disabled }),
});

/** @hime5 dorvelin.image-cropper.axis */
type Axis = "x" | "y";

const isFlipped = ({ flipX, flipY }: AnyCrop, axis: Axis): boolean =>
  ({ x: flipX, y: flipY })[axis];

const flipped = (crop: AnyCrop, axis: Axis): AnyCrop =>
  ({ x: { ...crop, flipX: !crop.flipX }, y: { ...crop, flipY: !crop.flipY } })[axis];

/**
 * @internal
 */
export const HeadlessImageCropper = Html.component({
  name: "ImageCropper",
  props: ImageCropperProps,
  model: Schema.Null,
  message: DialMessage,
  events: ImageCropperEvents,
  restore: false,
}).make({
  init: Function.constNull,
  update: { Told: (step, { event }) => step.emit(event) },
  parts: (part) => {
    const { props } = part;
    const { value, labels = ENGLISH, disabled = false } = props;
    const zoomed = (zoom: number): AnyCrop => panned(value, { ...value, zoom });
    const turned = (turn: number): AnyCrop => ({ ...value, turn });
    const quarter = (degrees: number): AnyCrop => turned(turnedTo(value.turn + degrees));
    const dials = {
      root: part.part("div", (element) => element.attrs(rootMarks(props))),
      zoom: part.part("input", (element) =>
        element
          .attrs({ ...zoomRange(props), "aria-label": labels.zoom })
          .value(String(value.zoom))
          .on("input", setting(zoomed, false))
          .on("change", setting(zoomed, true)),
      ),
      turn: part.part("input", (element) =>
        element
          .attrs({
            ...TURNS,
            type: "range",
            "aria-label": labels.turn,
            ...flags({ disabled }),
          })
          .value(String(value.turn))
          .on("input", setting(turned, false))
          .on("change", setting(turned, true)),
      ),
      turnBy: part.part("button", (element, degrees: number) =>
        element
          .attr("type", "button")
          .disabled(disabled)
          .on("click", set(quarter(degrees), true)),
      ),
      flip: part.part("button", (element, axis: Axis) =>
        element
          .attrs({
            type: "button",
            "aria-pressed": truth(isFlipped(value, axis)),
          })
          .disabled(disabled)
          .on("click", set(flipped(value, axis), true)),
      ),
    };
    return part.child(CropView, {
      props,
      onEmit: (event) => DialMessage.Told({ event }),
      parts: (view) => ({ ...view, ...dials }),
    });
  },
});

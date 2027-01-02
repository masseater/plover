import { Function, Option, Schema, pipe } from "effect";
import { Mount, UiSchema } from "effect/ui";
import type { Component } from "effect/ui";
import { Html } from "effect/ui/html";

import { Moved, isSettled } from "#/behaviors/index.ts";
import type { Edge } from "#/behaviors/index.ts";
import { flags, truth } from "#/flag.ts";
import { PERCENT_SCALE } from "#/numbers.ts";
import { ownStyle } from "#/own-style.ts";

import { Crop, Size, gripped, imageTransform, panned, ratioInView, withRatio } from "./geometry.ts";
import type { AnyCrop } from "./geometry.ts";
import { MeasureImage, Pulled, TrackGrip, TrackView, alongEdge } from "./mounts.ts";

/**
 * @hime5 dorvelin.image-cropper.labels
 * @stability experimental
 */
export const ImageCropperLabels = Schema.Struct({
  view: Schema.String,
  box: Schema.String,
  handle: Schema.String,
  zoom: Schema.String,
  turn: Schema.String,
});

/**
 * @hime5 dorvelin.image-cropper.props
 * @stability experimental
 */
export const ImageCropperProps = Schema.Struct({
  source: Schema.String,
  alt: Schema.String,
  value: Crop,
  ratio: Schema.optional(Schema.Finite),
  minZoom: Schema.optional(Schema.Finite),
  maxZoom: Schema.optional(Schema.Finite),
  label: Schema.optional(Schema.String),
  labels: Schema.optional(ImageCropperLabels),
  disabled: Schema.optional(Schema.Boolean),
});

/** @internal */
export type Props = typeof ImageCropperProps.Type;

/**
 * @hime5 dorvelin.image-cropper.events
 * @stability experimental
 */
export const ImageCropperEvents = UiSchema.TaggedEnum({
  Changed: { value: Crop, settled: Schema.Boolean },
});

/** @stability experimental */
export const imageCropperEvents = (): typeof ImageCropperEvents => ImageCropperEvents;

/** @hime5 dorvelin.image-cropper.message */
const CropperMessage = UiSchema.TaggedEnum({
  Measured: { size: Size },
  Pulled: { pull: Pulled },
  Moved: { camera: Moved },
});

type Message = typeof CropperMessage.Type;

/** @hime5 dorvelin.image-cropper.model */
const CropperModel = Schema.Struct({
  size: Schema.NullOr(Size),
  from: Schema.NullOr(Crop),
});

type Model = typeof CropperModel.Type;

type Step = Component.Update<Model, Message, typeof ImageCropperEvents.Type, Props>;

/**
 * @hime5 dorvelin.image-cropper.least-zoom
 * @internal
 */
export const LEAST = 1;

/**
 * @hime5 dorvelin.image-cropper.most-zoom
 * @internal
 */
export const MOST = 5;

const viewRatio = ({ ratio }: Props, { size }: Model): Option.Option<number> =>
  pipe(
    Option.all([Option.fromUndefinedOr(ratio), Option.fromNullOr(size)]),
    Option.map(([wanted, natural]) => ratioInView(wanted, natural)),
  );

/** @internal */
export const changed = (value: AnyCrop, settled: boolean): typeof ImageCropperEvents.Type =>
  ImageCropperEvents.Changed({ value, settled });

const measured = (step: Step, size: typeof Size.Type): ReturnType<Step["emit"]> => {
  const next = step.evolve({ size });
  return pipe(
    viewRatio(step.props, next.model),
    Option.match({
      onNone: () => next,
      onSome: (ratio) => next.emit(changed(withRatio(step.props.value, ratio), true)),
    }),
  );
};

const pulled = (step: Step, pull: typeof Pulled.Type): ReturnType<Step["emit"]> => {
  const { props, model } = step;
  const from = model.from ?? props.value;
  const settled = isSettled(pull.phase);
  const held = pipe(
    Option.liftPredicate(from, () => !settled),
    Option.getOrNull,
  );
  if (pull.phase === "cancel") {
    return step.evolve({ from: held }).emit(changed(from, settled));
  }
  const value = gripped(from, pull, Option.getOrUndefined(viewRatio(props, model)));
  return step.evolve({ from: held }).emit(changed(value, settled));
};

/**
 * @hime5 dorvelin.image-cropper.english
 * @internal
 */
export const ENGLISH = {
  view: "Image position",
  box: "Crop area",
  handle: "Resize from",
  zoom: "Zoom",
  turn: "Rotation",
} as const;

type Mounted<Told> = Mount.Issued<Message, never, HTMLElement, Told>;

const viewing = (props: Props): Mounted<typeof Moved.Type> => {
  const { value, minZoom = LEAST, maxZoom = MOST, disabled = false } = props;
  const { x, y, zoom } = value;
  return pipe(
    TrackView({ x, y, zoom, minZoom, maxZoom, disabled }),
    Mount.map((camera) => CropperMessage.Moved({ camera })),
  );
};

const gripping = (
  { disabled = false }: Props,
  edge?: typeof Edge.Type,
): Mounted<typeof Pulled.Type> =>
  pipe(
    TrackGrip({ edge, disabled }),
    Mount.map((pull) => CropperMessage.Pulled({ pull })),
  );

const measuring = ({ source }: Props): Mounted<typeof Size.Type> =>
  pipe(
    MeasureImage({ source }),
    Mount.map((size) => CropperMessage.Measured({ size })),
  );

/** @hime5 dorvelin.image-cropper.covering */
const COVERING = { display: "block", width: "100%", height: "100%" } as const;

const boxPlace = ({
  box,
}: AnyCrop): Readonly<Record<"position" | "left" | "top" | "width" | "height", string>> => ({
  position: "absolute",
  left: `${box.x * PERCENT_SCALE}%`,
  top: `${box.y * PERCENT_SCALE}%`,
  width: `${box.width * PERCENT_SCALE}%`,
  height: `${box.height * PERCENT_SCALE}%`,
});

const aspectOf = ({ size }: Model): string =>
  pipe(
    Option.fromNullOr(size),
    Option.match({
      onNone: () => "auto",
      onSome: ({ width, height }) => `${width} / ${height}`,
    }),
  );

/**
 * @internal
 */
export const CropView = Html.component({
  name: "ImageCropView",
  props: ImageCropperProps,
  model: CropperModel,
  message: CropperMessage,
  events: ImageCropperEvents,
  restore: false,
}).make({
  init: () => ({ size: Function.constNull(), from: Function.constNull() }),
  update: {
    Measured: (step, { size }) => measured(step, size),
    Pulled: (step, { pull }) => pulled(step, pull),
    Moved: (step, { camera }) =>
      step.emit(changed(panned(step.props.value, camera), camera.settled)),
  },
  parts: (part, model) => {
    const { props } = part;
    const { value, labels = ENGLISH, disabled = false } = props;
    return {
      view: part.part("div", (element) =>
        element
          .attrs({ role: "group", tabindex: "0", "data-crop-view": "", "aria-label": labels.view })
          .forward(
            ownStyle({ position: "relative", overflow: "hidden", aspectRatio: aspectOf(model) }),
          )
          .onMount(viewing(props)),
      ),
      image: part.part("img", (element) =>
        element
          .attrs({ src: props.source, alt: props.alt, draggable: truth(false) })
          .forward(ownStyle({ ...COVERING, transform: imageTransform(value) }))
          .onMount(measuring(props)),
      ),
      box: part.part("div", (element) =>
        element
          .attrs({ role: "group", tabindex: "0", "data-viewport-item": "" })
          .attrs({
            "aria-label": labels.box,
            ...flags({ "data-pulling": model.from !== Function.constNull() }),
          })
          .forward(ownStyle(boxPlace(value)))
          .onMount(gripping(props)),
      ),
      handle: part.part("button", (element, edge: typeof Edge.Type) =>
        element
          .attrs({ type: "button", "data-edge": edge, "data-viewport-item": "" })
          .attr("aria-label", `${labels.handle} ${alongEdge(edge)}`)
          .disabled(disabled)
          .onMount(gripping(props, edge)),
      ),
    };
  },
});

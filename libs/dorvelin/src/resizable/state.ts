import { Array as Arr, Boolean as Bool, Option, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";
import { ListNavigation } from "effect/ui/kit";

import { KEY } from "#/keys.ts";
import { HUNDRED, TWO } from "#/numbers.ts";
import { ownStyle } from "#/own-style.ts";

import { ResizablePanel, handleRange, isFolded } from "./layout.ts";
import { Pulled } from "./mounts.ts";

/**
 * @hime5 dorvelin.resizable.sizes-schema
 * @internal
 */
export const SizesSchema = Schema.Array(Schema.Finite);

/**
 * @hime5 dorvelin.resizable.props
 * @stability experimental
 */
export const ResizableProps = Schema.Struct({
  panels: Schema.Array(ResizablePanel),
  sizes: SizesSchema,
  label: Schema.optional(Schema.String),
  orientation: Schema.optional(ListNavigation.Orientation),
  step: Schema.optional(Schema.Finite),
  storageKey: Schema.optional(Schema.String),
  disabled: Schema.optional(Schema.Boolean),
});

/** @internal */
export type Props = typeof ResizableProps.Type;

/**
 * @hime5 dorvelin.resizable.events
 * @stability experimental
 */
export const ResizableEvents = UiSchema.TaggedEnum({
  Resized: { sizes: SizesSchema, settled: Schema.Boolean },
});

/** @stability experimental */
export const resizableEvents = (): typeof ResizableEvents => ResizableEvents;

/**
 * @hime5 dorvelin.resizable.message
 * @internal
 */
export const ResizableMessage = UiSchema.TaggedEnum({
  Pulled: { handle: Schema.Finite, pull: Pulled },
  Stepped: { handle: Schema.Finite, by: Schema.Finite },
  Folded: { value: Schema.String },
  Restored: { sizes: SizesSchema },
});

/** @hime5 dorvelin.resizable.key-step */
const STEP = 5;

const stepFor = (
  { orientation = "horizontal", step = STEP }: Props,
  key: string,
  rtl: boolean,
): Option.Option<number> => {
  const { next, previous } = ListNavigation.arrowKeys(orientation, rtl);
  const steps = new Map([
    [next, step],
    [previous, -step],
    [KEY.Home, -HUNDRED],
    [KEY.End, HUNDRED],
  ]);
  return Option.fromUndefinedOr(steps.get(key));
};

const foldable = ({ panels }: Props, handle: number): Option.Option<string> =>
  pipe(
    panels,
    Arr.drop(handle),
    Arr.take(TWO),
    Arr.findFirst(({ collapsible }) => collapsible === true),
    Option.map(({ value }) => value),
  );

/**
 * @hime5 dorvelin.resizable.handle-key
 * @internal
 */
export interface HandleKey {
  readonly handle: number;
  readonly key: string;
  readonly rtl: boolean;
}

/** @internal */
export const pressedOn = (
  props: Props,
  { handle, key, rtl }: HandleKey,
): typeof ResizableMessage.Type | undefined => {
  if (key === KEY.Enter) {
    return pipe(
      foldable(props, handle),
      Option.map((value) => ResizableMessage.Folded({ value })),
      Option.getOrUndefined,
    );
  }
  return pipe(
    stepFor(props, key, rtl),
    Option.map((by) => ResizableMessage.Stepped({ handle, by })),
    Option.getOrUndefined,
  );
};

const panelState = (
  { panels, sizes }: Props,
  value: string,
): { readonly size: number; readonly folded: boolean } =>
  pipe(
    Arr.zip(panels, sizes),
    Arr.findFirst(([panel]) => panel.value === value),
    Option.map(([panel, size]) => ({ size, folded: isFolded(panel, size) })),
    Option.getOrElse(() => ({ size: 0, folded: false })),
  );

/** @internal */
export const isPanelFolded = (props: Props, value: string): boolean =>
  panelState(props, value).folded;

/** @internal */
export const panelStyle = (props: Props, value: string): ReturnType<typeof ownStyle> =>
  ownStyle({
    flex: `${panelState(props, value).size} 1 0px`,
    overflow: "hidden",
    minWidth: "0",
    minHeight: "0",
  });

/** @internal */
export const namedAt = ({ panels }: Props, index: number): string =>
  pipe(
    Arr.get(panels, index),
    Option.map(({ value }) => value),
    Option.getOrElse(() => ""),
  );

/** @internal */
export const labelAt = ({ panels }: Props, index: number): string | undefined =>
  pipe(
    Arr.get(panels, index),
    Option.flatMap(({ label }) => Option.fromUndefinedOr(label)),
    Option.getOrUndefined,
  );

/** @internal */
export const rootMarks = ({
  label,
  orientation = "horizontal",
}: Props): Readonly<Record<string, string | undefined>> => ({
  role: "group",
  "aria-label": label,
  "data-resizable": orientation,
});

/** @internal */
export const separator = (
  { panels, sizes, orientation = "horizontal" }: Props,
  handle: number,
): Readonly<
  Record<"aria-valuenow" | "aria-valuemin" | "aria-valuemax", string> & {
    role: "separator";
    "aria-orientation": ListNavigation.Orientation;
  }
> => {
  const { now, min, max } = handleRange(panels, sizes, handle);
  return {
    role: "separator",
    "aria-orientation": Bool.match(orientation === "horizontal", {
      onFalse: () => "horizontal" as const,
      onTrue: () => "vertical" as const,
    }),
    "aria-valuenow": String(now),
    "aria-valuemin": String(min),
    "aria-valuemax": String(max),
  };
};

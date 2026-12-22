import { Array as Arr, Boolean as Bool, Option, Result, Schema, pipe } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { DirectionProvider, ListNavigation } from "effect/ui/kit";

import { isRightToLeft } from "#/active-list/index.ts";
import { describePart, sets, takes } from "#/describe-part/index.ts";
import { flag, only, stateless } from "#/flag.ts";
import { HUNDRED, TWO } from "#/numbers.ts";

import { ResizablePanel, areSizes, foldToggled, handleRange, isFolded, resized } from "./layout.ts";
import { KeepSizes, Pulled, TrackHandle } from "./mounts.ts";

export { ResizablePanel } from "./layout.ts";

/** @hime5 dorvelin.resizable.sizes */
const SizesSchema = Schema.Array(Schema.Finite);

/**
 * @hime5 dorvelin.resizable.props
 * @stability experimental
 */
export const ResizableProps = Schema.Struct({
  panels: Schema.Array(ResizablePanel),
  sizes: SizesSchema,
  orientation: Schema.optional(ListNavigation.Orientation),
  step: Schema.optional(Schema.Finite),
  storageKey: Schema.optional(Schema.String),
  disabled: Schema.optional(Schema.Boolean),
});

type Props = typeof ResizableProps.Type;

/**
 * @hime5 dorvelin.resizable.events
 * @stability experimental
 */
export const ResizableEvents = UiSchema.TaggedEnum({
  Resized: { sizes: SizesSchema, settled: Schema.Boolean },
});

/** @hime5 dorvelin.resizable.message */
const ResizableMessage = UiSchema.TaggedEnum({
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
    ["Home", -HUNDRED],
    ["End", HUNDRED],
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

/** @hime5 dorvelin.resizable.handle-key */
interface HandleKey {
  readonly handle: number;
  readonly key: string;
  readonly rtl: boolean;
}

const pressedOn = (
  props: Props,
  { handle, key, rtl }: HandleKey,
): typeof ResizableMessage.Type | undefined => {
  if (key === "Enter") {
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

const namedAt = ({ panels }: Props, index: number): string =>
  pipe(
    Arr.get(panels, index),
    Option.map(({ value }) => value),
    Option.getOrElse(() => ""),
  );

const separator = (
  { panels, sizes, orientation = "horizontal" }: Props,
  handle: number,
): Readonly<
  Record<"aria-valuenow" | "aria-valuemin" | "aria-valuemax", string> & {
    role: "separator";
    "aria-orientation": "horizontal" | "vertical";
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

/** @hime5 dorvelin.resizable.settled-phases */
const SETTLED = ["end", "cancel"] as const;

/** @hime5 dorvelin.resizable.headless */
const Headless = Html.component({
  name: "Resizable",
  props: ResizableProps,
  model: Schema.Struct({ from: Schema.NullOr(SizesSchema) }),
  message: ResizableMessage,
  events: ResizableEvents,
  reads: { direction: { provider: DirectionProvider, optional: true } },
  restore: false,
}).make({
  init: () => ({ from: stateless() }),
  update: {
    Pulled: (step, { handle, pull }) => {
      const from = step.model.from ?? step.props.sizes;
      const settled = Arr.contains(SETTLED, pull.phase);
      const by = pull.by * Number(pull.phase !== "cancel");
      const held = pipe(
        Option.some(from),
        Option.filter(() => !settled),
        Option.getOrNull,
      );
      const sizes = resized(step.props.panels, from, { handle, by });
      return step.evolve({ from: held }).emit(ResizableEvents.Resized({ sizes, settled }));
    },
    Stepped: (step, { handle, by }) => {
      const sizes = resized(step.props.panels, step.props.sizes, { handle, by });
      return step.emit(ResizableEvents.Resized({ sizes, settled: true }));
    },
    Folded: (step, { value }) =>
      pipe(
        foldToggled(step.props.panels, step.props.sizes, value),
        Option.match({
          onNone: () => step.model,
          onSome: (sizes) => step.emit(ResizableEvents.Resized({ sizes, settled: true })),
        }),
      ),
    Restored: (step, { sizes }) => {
      if (!areSizes(step.props.panels, sizes)) {
        return step.model;
      }
      return step.emit(ResizableEvents.Resized({ sizes, settled: true }));
    },
  },
  parts: (part, model) => {
    const { props } = part;
    const { sizes, orientation = "horizontal", storageKey, disabled = false } = props;
    const rtl = isRightToLeft(part.reads.direction);
    return {
      resizing: model.from !== stateless(),
      root: part.part("div", (element) =>
        element.attr("data-resizable", orientation).onMount(
          pipe(
            KeepSizes({ name: storageKey, sizes }),
            Mount.map((kept) => ResizableMessage.Restored({ sizes: kept })),
          ),
        ),
      ),
      panel: part.part("div", (element, value: string) => {
        const { size, folded } = panelState(props, value);
        return element
          .attrs({ id: part.id("panel", value), "data-collapsed": flag(folded) })
          .style({ flex: `${size} 1 0px`, overflow: "hidden", minWidth: "0", minHeight: "0" });
      }),
      handle: part.part("div", (element, handle: number) =>
        element
          .attrs(separator(props, handle))
          .attrs({
            tabindex: "0",
            "aria-controls": part.id("panel", namedAt(props, handle)),
            "data-resizing": flag(model.from !== stateless()),
          })
          .on("keydown", ({ key }) => only(!disabled, pressedOn(props, { handle, key, rtl })), {
            preventDefault: true,
          })
          .onMount(
            pipe(
              TrackHandle({ disabled, handle }),
              Mount.map((told) => ResizableMessage.Pulled(told)),
            ),
          ),
      ),
    };
  },
});

/** @stability experimental */
export const Resizable = describePart(Headless, {
  kind: "resizable",
  anchors: ["root"],
  face: (props) => ({
    value: props.sizes,
    disabled: props.disabled,
    options: pipe(
      props.panels,
      Arr.map(({ value }) => ({ value })),
    ),
  }),
  actions: {
    set: sets(
      "Set the share of every panel, summing to 100.",
      SizesSchema,
      (props: Props, sizes) => {
        if (!areSizes(props.panels, sizes)) {
          return Result.fail("the shares do not fit the panels");
        }
        return Result.succeed(ResizableEvents.Resized({ sizes, settled: true }));
      },
    ),
    toggle: takes("Collapse a panel, or open it again.", Schema.String, (props: Props, value) =>
      pipe(
        foldToggled(props.panels, props.sizes, value),
        Option.map((sizes) => ResizableEvents.Resized({ sizes, settled: true })),
        Result.fromOption(() => `${value} cannot be collapsed`),
      ),
    ),
  },
});

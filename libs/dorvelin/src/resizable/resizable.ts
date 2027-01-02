import { Function, Array as Arr, Option, Result, Schema, pipe } from "effect";
import { Mount } from "effect/ui";
import { Html } from "effect/ui/html";
import { DirectionProvider } from "effect/ui/kit";

import { isRightToLeft } from "#/active-list/index.ts";
import { describePart, sets, takes } from "#/describe-part/index.ts";
import { flags } from "#/flag.ts";

import { areSizes, foldToggled, resized } from "./layout.ts";
import { KeepSizes, TrackHandle } from "./mounts.ts";
import {
  ResizableEvents,
  ResizableMessage,
  ResizableProps,
  SizesSchema,
  labelAt,
  namedAt,
  isPanelFolded,
  panelStyle,
  pressedOn,
  rootMarks,
  separator,
} from "./state.ts";
import type { Props } from "./state.ts";

const Headless = Html.component({
  name: "Resizable",
  props: ResizableProps,
  model: Schema.Struct({ from: Schema.NullOr(SizesSchema), before: SizesSchema }),
  message: ResizableMessage,
  events: ResizableEvents,
  reads: { direction: { provider: DirectionProvider, optional: true } },
  restore: false,
}).make({
  init: () => ({ from: Function.constNull(), before: [] }),
  update: {
    Pulled: (step, { handle, pull }) => {
      const from = step.model.from ?? step.props.sizes;
      const { by, settled } = pull;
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
        foldToggled(step.props.panels, step.props.sizes, { value, before: step.model.before }),
        Option.match({
          onNone: () => step.model,
          onSome: (sizes) =>
            step
              .evolve({ before: step.props.sizes })
              .emit(ResizableEvents.Resized({ sizes, settled: true })),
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
    const { sizes, storageKey, disabled = false } = props;
    const rtl = isRightToLeft(part.reads.direction);
    return {
      resizing: model.from !== Function.constNull(),
      root: part.part("div", (element) =>
        element.attrs(rootMarks(props)).onMount(
          pipe(
            KeepSizes({ name: storageKey, sizes }),
            Mount.map((kept) => ResizableMessage.Restored({ sizes: kept })),
          ),
        ),
      ),
      panel: part.part("div", (element, value: string) =>
        element
          .attrs({
            id: part.id("panel", value),
            ...flags({ "data-collapsed": isPanelFolded(props, value) }),
          })
          .forward(panelStyle(props, value)),
      ),
      handle: part.part("div", (element, handle: number) =>
        element
          .attrs(separator(props, handle))
          .attrs({
            tabindex: "0",
            "aria-controls": part.id("panel", namedAt(props, handle)),
            "aria-label": Option.getOrUndefined(labelAt(props, handle)),
            ...flags({ "data-resizing": model.from !== Function.constNull() }),
          })
          .on(
            "keydown",
            ({ key }) =>
              pipe(
                pressedOn(props, { handle, key, rtl }),
                Option.filter(() => !disabled),
                Option.getOrUndefined,
              ),
            { preventDefault: true },
          )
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
      Arr.map(({ value, label }) => ({ value, label })),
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
        foldToggled(props.panels, props.sizes, { value, before: [] }),
        Option.map((sizes) => ResizableEvents.Resized({ sizes, settled: true })),
        Result.fromOption(() => `${value} cannot be collapsed`),
      ),
    ),
  },
});

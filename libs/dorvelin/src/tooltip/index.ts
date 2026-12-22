import { Option, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  Tooltip as KitTooltip,
  TooltipEvents as KitTooltipEvents,
  TooltipProps as KitTooltipProps,
} from "effect/ui/kit";

import { openFace, opens } from "#/describe-choices/index.ts";
import { describePart } from "#/describe-part/index.ts";
import { only, stateless } from "#/flag.ts";
import { Shortcut, shortcutAttribute, shortcutText } from "#/shortcut/index.ts";

/**
 * @hime5 dorvelin.tooltip.props
 * @stability experimental
 */
export const TooltipProps = Schema.Struct({
  ...KitTooltipProps.fields,
  shortcut: Schema.optional(Shortcut),
  toggle: Schema.optional(Schema.Boolean),
});

/** @hime5 dorvelin.tooltip.message */
const TooltipMessage = UiSchema.TaggedEnum({
  Asked: { event: KitTooltipEvents },
  Pressed: {},
});

/** @hime5 dorvelin.tooltip.headless */
const Headless = Html.component({
  name: "DorvelinTooltip",
  props: TooltipProps,
  model: Schema.Null,
  message: TooltipMessage,
  events: KitTooltipEvents,
  restore: false,
}).make({
  init: stateless,
  update: {
    Asked: (step, { event }) => step.emit(event),
    Pressed: (step) => {
      if (step.props.open) {
        return step.emit(KitTooltipEvents.RequestedClose());
      }
      return step.emit(KitTooltipEvents.RequestedOpen());
    },
  },
  parts: (part) => {
    const { shortcut, toggle = false, ...props } = part.props;
    const keys = Option.fromUndefinedOr(shortcut);
    return part.child(KitTooltip, {
      props: { ...props, closeOnClick: props.closeOnClick === true && !toggle },
      onEmit: (event) => TooltipMessage.Asked({ event }),
      parts: (tooltip) => ({
        ...tooltip,
        trigger: part.part(tooltip.trigger, (element) =>
          element
            .attr(
              "aria-keyshortcuts",
              pipe(
                keys,
                Option.map((pressed) => shortcutAttribute(pressed)),
                Option.getOrUndefined,
              ),
            )
            .on("click", () => only(toggle, TooltipMessage.Pressed())),
        ),
        shortcut: part.part("kbd", (element) =>
          element.children(
            pipe(
              keys,
              Option.map((pressed) => shortcutText(pressed)),
              Option.getOrElse(() => ""),
            ),
          ),
        ),
      }),
    });
  },
});

/** @stability experimental */
export const Tooltip = describePart(Headless, {
  kind: "tooltip",
  anchors: ["trigger", "popup"],
  face: openFace,
  actions: {
    set: opens(
      () => KitTooltipEvents.RequestedOpen(),
      () => KitTooltipEvents.RequestedClose(),
    ),
  },
});

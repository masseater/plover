import { Result, Schema, pipe } from "effect";
import { Command, Mount, UiSchema, View } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { ScrollArea as KitScrollArea, ScrollAreaProps as KitScrollAreaProps } from "effect/ui/kit";

import { describePart, performs } from "#/describe-part/index.ts";
import { only, shownWhen } from "#/flag.ts";
import { scrolls } from "#/kit-parts/index.ts";

import { StickToEnd } from "./stick-to-end.ts";

/**
 * @hime5 dorvelin.scroll-area.scrollbar-shown
 * @stability experimental
 */
export const ScrollbarShown = Schema.Literals(["always", "overflow", "hover", "scroll"]);

/**
 * @hime5 dorvelin.scroll-area.props
 * @stability experimental
 */
export const ScrollAreaProps = Schema.Struct({
  ...KitScrollAreaProps.fields,
  stickToEnd: Schema.optional(Schema.Boolean),
  scrollbars: Schema.optional(ScrollbarShown),
});

/** @stability experimental */
export interface ScrollbarOptions<Bar, Thumb> {
  readonly element: Bar;
  readonly thumb: Thumb;
  readonly orientation?: "horizontal" | "vertical" | undefined;
  readonly keepMounted?: boolean | undefined;
}

/** @hime5 dorvelin.scroll-area.message */
const ScrollAreaMessage = UiSchema.TaggedEnum({
  Reached: { atEnd: Schema.Boolean },
  PressedToEnd: {},
});

/** @hime5 dorvelin.scroll-area.end-ref */
const End = Html.ref("DorvelinScrollAreaEnd", "div");

/** @hime5 dorvelin.scroll-area.headless */
const Headless = Html.component({
  name: "DorvelinScrollArea",
  props: ScrollAreaProps,
  model: Schema.Struct({ atEnd: Schema.Boolean }),
  message: ScrollAreaMessage,
  restore: false,
}).make({
  init: () => ({ atEnd: true }),
  update: {
    Reached: (step, { atEnd }) => step.evolve({ atEnd }),
    PressedToEnd: (step) =>
      step.run(
        pipe(
          HtmlCommand.ScrollIntoView.make({ ref: End, options: { block: "end" } }),
          Command.asNoop,
        ),
      ),
  },
  parts: (part, { atEnd }) => {
    const { stickToEnd = false, scrollbars = "overflow", ...props } = part.props;
    const reached = pipe(
      StickToEnd({ sticks: stickToEnd }),
      Mount.map((now) => ScrollAreaMessage.Reached({ atEnd: now })),
    );
    return part.child(KitScrollArea, {
      props,
      parts: (area) => {
        const shown = {
          always: true,
          overflow: true,
          hover: area.hovering || area.scrolling,
          scroll: area.scrolling,
        }[scrollbars];
        return {
          ...area,
          atEnd,
          viewport: part.part(area.viewport, (element) => element.onMount(reached)),
          content: part.part(area.content, (element) => element.ref(End)),
          scrollbar: View.wrapPart(
            area.scrollbar,
            <Bar extends View.PartTarget<"div">, Thumb extends View.PartTarget<"div">>(
              options: ScrollbarOptions<Bar, Thumb>,
            ): ReturnType<typeof area.scrollbar<Bar, Thumb>> | undefined => {
              const { keepMounted = scrollbars === "always" } = options;
              return only(shown, area.scrollbar({ ...options, keepMounted }));
            },
          ),
          toEnd: shownWhen(
            !atEnd,
            part.part("button", (element) =>
              element.attr("type", "button").on("click", ScrollAreaMessage.PressedToEnd()),
            ),
          ),
        };
      },
    });
  },
});

/** @stability experimental */
export const ScrollArea = describePart(Headless, {
  kind: "scroll-area",
  anchors: ["viewport"],
  face: (_props, element) => ({
    value: { top: element.scrollTop, left: element.scrollLeft },
    max: element.scrollHeight - element.clientHeight,
  }),
  actions: {
    scroll: scrolls,
    end: performs("Scroll to the end.", Schema.Boolean, (element) => {
      element.scrollTo({ top: element.scrollHeight, behavior: "instant" });
      return Result.succeed(element);
    }),
  },
});

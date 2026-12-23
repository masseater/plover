import { Array as Arr, Option, Result, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  Drawer as KitDrawer,
  DrawerEvents as KitDrawerEvents,
  DrawerProps as KitDrawerProps,
  DrawerSnapPoint,
} from "effect/ui/kit";

import { NO_TRIGGER, openFace, opens, popupDoor } from "#/describe-choices/index.ts";
import { describePart, takes } from "#/describe-part/index.ts";
import { stateless } from "#/flag.ts";
import { Spring, springEasing } from "#/motion/index.ts";
import { ownStyle } from "#/own-style.ts";

import { FollowSwipe, STRETCHED_STYLE } from "./follow-swipe.ts";

/**
 * @hime5 dorvelin.drawer.props
 * @stability experimental
 */
export const DrawerProps = Schema.Struct({
  ...KitDrawerProps.fields,
  spring: Schema.optional(Spring),
  themeColor: Schema.optional(Schema.String),
});

/** @hime5 dorvelin.drawer.message */
const DrawerMessage = UiSchema.TaggedEnum({ Asked: { event: KitDrawerEvents } });

const springStyle = (spring: typeof Spring.Type | undefined): Readonly<Record<string, string>> =>
  pipe(
    Option.fromUndefinedOr(spring),
    Option.map(springEasing),
    Option.match({
      onNone: () => ({}),
      onSome: ({ easing, millis }) => ({
        "transition-timing-function": easing,
        "transition-duration": `${millis}ms`,
      }),
    }),
  );

/** @hime5 dorvelin.drawer.headless */
const Headless = Html.component({
  name: "DorvelinDrawer",
  props: DrawerProps,
  model: Schema.Null,
  message: DrawerMessage,
  events: KitDrawerEvents,
  restore: false,
}).make({
  init: stateless,
  update: { Asked: (step, { event }) => step.emit(event) },
  parts: (part) => {
    const { spring, themeColor, ...props } = part.props;
    const moving = springStyle(spring);
    return part.child(KitDrawer, {
      props,
      onEmit: (event) => DrawerMessage.Asked({ event }),
      parts: (drawer) => ({
        ...drawer,
        popup: part.part(drawer.popup, (element) =>
          element.forward(ownStyle(moving)).onMount(FollowSwipe({ themeColor })),
        ),
        backdrop: part.part(drawer.backdrop, (element) => element.forward(ownStyle(moving))),
        stretched: part.part("div", (element) => element.forward(ownStyle(STRETCHED_STYLE))),
      }),
    });
  },
});

/** @stability experimental */
export const Drawer = describePart(Headless, {
  kind: "drawer",
  anchors: ["trigger", "popup"],
  face: openFace,
  actions: {
    set: opens(
      ({ triggerId = NO_TRIGGER }) =>
        KitDrawerEvents.RequestedOpen({ triggerId, reason: "trigger-press" }),
      () => KitDrawerEvents.RequestedClose({ reason: "close-press" }),
    ),
    snap: takes("Move it to one of its snap points.", DrawerSnapPoint, (props, snapPoint) => {
      if (pipe(props.snapPoints ?? [], Arr.contains(snapPoint))) {
        return Result.succeed(KitDrawerEvents.Snapped({ snapPoint }));
      }
      return Result.fail("not one of the snap points");
    }),
  },
  doors: popupDoor,
});

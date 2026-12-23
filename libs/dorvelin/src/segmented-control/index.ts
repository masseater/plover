import { Schema, Struct, pipe } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  RadioGroup as KitRadioGroup,
  RadioGroupEvents,
  RadioGroupProps as KitRadioGroupProps,
} from "effect/ui/kit";

import { behavior } from "#/behaviors/index.ts";
import { choiceIn, locksOf } from "#/describe-choices/index.ts";
import { describePart, sets } from "#/describe-part/index.ts";
import { stateless } from "#/flag.ts";
import { ONE } from "#/numbers.ts";

/**
 * @hime5 dorvelin.segmented-control.props
 * @stability experimental
 */
export const SegmentedControlProps = Schema.Struct({
  ...pipe(KitRadioGroupProps.fields, Struct.omit(["value"])),
  value: Schema.String,
});

/** @hime5 dorvelin.segmented-control.events */
const Message = UiSchema.TaggedEnum({ Picked: { value: Schema.String } });

/** @hime5 dorvelin.segmented-control.right-to-left */
const RIGHT_TO_LEFT = "rtl";

const startOf = (node: HTMLElement, { offsetLeft, offsetWidth }: HTMLElement): number => {
  if (getComputedStyle(node).direction === RIGHT_TO_LEFT) {
    return node.clientWidth - offsetLeft - offsetWidth;
  }
  return offsetLeft;
};

/** @hime5 dorvelin.segmented-control.follow-segment */
const FollowSegment = behavior<never>()(
  "DorvelinFollowSegment",
  { value: Schema.String },
  ({ node, signal, whenChanged, after }) => {
    const follow = (): void => {
      const segment = node.querySelector("[role=radio][aria-checked=true]");
      if (segment instanceof HTMLElement) {
        node.style.setProperty("--segment-start", `${startOf(node, segment)}px`);
        node.style.setProperty("--segment-top", `${segment.offsetTop}px`);
        node.style.setProperty("--segment-width", `${segment.offsetWidth}px`);
        node.style.setProperty("--segment-height", `${segment.offsetHeight}px`);
      }
    };
    const observer = new ResizeObserver(follow);
    observer.observe(node);
    signal.addEventListener("abort", () => {
      observer.disconnect();
    });
    whenChanged(() => {
      after(ONE, follow);
    });
  },
);

/** @hime5 dorvelin.segmented-control.headless */
const Headless = Html.component({
  name: "SegmentedControl",
  props: SegmentedControlProps,
  model: Schema.Null,
  message: Message,
  events: RadioGroupEvents,
  restore: false,
}).make({
  init: stateless,
  update: {
    Picked: (step, { value }) => step.emit(RadioGroupEvents.Picked({ value })),
  },
  parts: (part) =>
    part.child(KitRadioGroup, {
      props: part.props,
      onEmit: ({ value }) => Message.Picked({ value }),
      parts: (group) => ({
        value: part.props.value,
        root: part.part(group.root, (element) =>
          element.onMount(FollowSegment({ value: part.props.value })),
        ),
        segment: group.radio,
        indicator: part.part("span", (element) => element.attr("aria-hidden", "true")),
      }),
    }),
});

/** @stability experimental */
export const SegmentedControl = describePart(Headless, {
  kind: "segmented-control",
  anchors: ["root"],
  items: ["segment"],
  face: (props) => ({ ...locksOf(props), value: props.value, options: props.items }),
  actions: {
    set: sets("Pick one segment.", Schema.String, (props, value) =>
      choiceIn(props.items, value, (picked) => RadioGroupEvents.Picked({ value: picked })),
    ),
  },
});

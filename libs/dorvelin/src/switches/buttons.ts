import { Schema } from "effect";
import { Switch as KitSwitch, Toggle as KitToggle } from "effect/ui/kit";
import type { SwitchProps as KitSwitchProps, ToggleProps as KitToggleProps } from "effect/ui/kit";

import { describeElement, sets } from "#/describe-part/index.ts";

/** @stability experimental */
export const Toggle = describeElement(
  KitToggle,
  {
    kind: "toggle",
    anchors: [],
    handler: "onToggle",
    face: (props: KitToggleProps) => ({ value: props.pressed, disabled: props.disabled }),
    actions: {
      set: sets("Press or release it.", Schema.Boolean, (_props, pressed) => ({ pressed })),
    },
  },
  ({ props = { pressed: false } }) => props,
);

/** @stability experimental */
export const Switch = describeElement(
  KitSwitch,
  {
    kind: "switch",
    anchors: ["root"],
    handler: "onToggle",
    face: (props: KitSwitchProps) => ({
      value: props.checked,
      disabled: props.disabled,
      readOnly: props.readOnly,
      required: props.required,
    }),
    actions: {
      set: sets("Turn on or off.", Schema.Boolean, (_props, checked) => ({ checked })),
    },
  },
  ({ props = { checked: false } }) => props,
);

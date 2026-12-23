import { Array as Arr, Option, Schema, pipe } from "effect";

import { sets } from "#/describe-part/index.ts";
import type { AgentDoor, AgentFace, PartAction } from "#/describe-part/index.ts";

/**
 * @hime5 dorvelin.describe-choices.popup-state
 * @internal
 */
export interface PopupState {
  readonly open: boolean;
  readonly disabled?: boolean | undefined;
}

/** @internal */
export const openFace = (props: PopupState): AgentFace => ({
  value: props.open,
  open: props.open,
  disabled: props.disabled,
});

/** @internal */
export const popupDoor = (props: PopupState): readonly AgentDoor[] => {
  if (props.open) {
    return [];
  }
  return [
    { label: "", open: { action: "set", value: true }, close: { action: "set", value: false } },
  ];
};

/** @internal */
export const openDoor = ({ open }: PopupState): readonly AgentDoor[] =>
  pipe(
    popupDoor({ open }),
    Arr.map(({ label }) => ({
      label,
      open: { action: "open", value: true },
      close: { action: "open", value: false },
    })),
  );

/**
 * @hime5 dorvelin.describe-choices.no-trigger
 * @internal
 */
export const NO_TRIGGER = Option.getOrNull(Option.none<string>());

/** @internal */
export const opens = <Props, Opened, Closed>(
  open: (props: Props) => Opened,
  close: (props: Props) => Closed,
): PartAction<Props, Opened | Closed> =>
  sets("Open or close it.", Schema.Boolean, (props, shown): Opened | Closed => {
    if (shown) {
      return open(props);
    }
    return close(props);
  });

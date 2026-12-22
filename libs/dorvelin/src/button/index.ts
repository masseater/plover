import { Button as KitButton } from "effect/ui/kit";
import type {
  ButtonElement as KitButtonElement,
  ButtonProps as KitButtonProps,
} from "effect/ui/kit";

import { describeElement, does } from "#/describe-part/index.ts";
import { flag, only, said } from "#/flag.ts";
import { Announce } from "#/live-region.ts";

/**
 * @hime5 dorvelin.button.props
 * @stability experimental
 */
export interface ButtonProps extends KitButtonProps {
  readonly pending?: boolean | undefined;
  readonly pendingText?: string | undefined;
}

/** @stability experimental */
export interface ButtonOptions<Msg, Needs = never> {
  readonly element?: KitButtonElement<Msg, Needs> | undefined;
  readonly props?: ButtonProps | undefined;
  readonly onPress?: NoInfer<Msg> | undefined;
}

/** @hime5 dorvelin.button.pending-text */
const PENDING_TEXT = "Loading";

const makeButton = <Msg, Needs = never>(
  html: { readonly button: KitButtonElement<Msg> },
  options: ButtonOptions<Msg, Needs> = {},
): KitButtonElement<Msg, Needs> => {
  const { pending = false, pendingText = PENDING_TEXT, ...props } = options.props ?? {};
  const blocked = pending || props.disabled === true;
  const button = KitButton(html, {
    element: options.element,
    onPress: options.onPress,
    props: {
      ...props,
      disabled: blocked,
      focusableWhenDisabled: pending || props.focusableWhenDisabled === true,
    },
  });
  return button
    .attrs({ "aria-busy": said(pending), "data-pending": flag(pending) })
    .onMount(Announce({ text: only(pending, pendingText) ?? "" }));
};

/** @stability experimental */
export const Button = describeElement(
  makeButton,
  {
    kind: "button",
    anchors: [],
    handler: "onPress",
    face: ({ disabled, pending }: ButtonProps) => ({ disabled, busy: pending }),
    actions: { press: does("Press it.", () => ({ _tag: "Pressed" as const })) },
  },
  ({ props }) => props ?? {},
);

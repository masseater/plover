import { Option, Predicate, Result, pipe } from "effect";
import { Button as KitButton } from "effect/ui/kit";
import type {
  ButtonElement as KitButtonElement,
  ButtonProps as KitButtonProps,
} from "effect/ui/kit";

import { describeElement, does } from "#/describe-part/index.ts";
import { flags, only, spoken } from "#/flag.ts";

import { Announce } from "./live-region.ts";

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
  const announced = Option.getOrElse(only(pending, pendingText), () => "");
  return button
    .attrs({
      ...spoken({ "aria-busy": pending }),
      ...flags({ "data-pending": pending }),
    })
    .onMount(Announce({ text: announced }));
};

/** @hime5 dorvelin.button.wired */
interface Wired extends ButtonProps {
  readonly wired: boolean;
}

/** @hime5 dorvelin.button.press */
const PRESS = does("Press it.", () => ({ _tag: "Pressed" as const }));

const clickedOn = (element: Element): ReturnType<typeof PRESS.request> =>
  pipe(
    Option.liftPredicate(element, (button) => button instanceof HTMLElement),
    Result.fromOption(() => "this button cannot be pressed"),
    Result.map((button) => {
      button.click();
      return { tag: "performed" as const };
    }),
  );

/** @stability experimental */
export const Button = describeElement(
  makeButton,
  {
    kind: "button",
    anchors: [],
    handler: "onPress",
    face: ({ disabled, pending }: Wired) => ({ disabled, busy: pending }),
    actions: {
      press: {
        ...PRESS,
        request: (props, value, element) => {
          if (props.wired) {
            return PRESS.request(props, value, element);
          }
          return clickedOn(element);
        },
      },
    },
  },
  (options) => ({
    ...options.props,
    wired: Predicate.hasProperty(options, "onPress") && Predicate.isNotUndefined(options.onPress),
  }),
);

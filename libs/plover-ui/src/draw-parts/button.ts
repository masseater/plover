import { Button as KitButton } from "@r_masseater/dorvelin";
import type { RegisteredTone } from "@r_masseater/plover-model/app-definition";
import { Option } from "effect";
import type { ButtonElement as KitButtonElement } from "effect/ui/kit";

import { flagged } from "#/mark-element/index.ts";
import type { ButtonSize, ButtonVariant } from "#/text/index.ts";

type KitButtonProps = NonNullable<Parameters<typeof KitButton>[1]>["props"];

/** @stability experimental */
export const Button = <Msg>(
  html: { readonly button: KitButtonElement<Msg> },
  options: Readonly<{
    props?: KitButtonProps;
    onPress?: NoInfer<Msg> | undefined;
    variant?: ButtonVariant | undefined;
    size?: ButtonSize | undefined;
    tone?: RegisteredTone | undefined;
    wide?: boolean | undefined;
  }> = {},
): KitButtonElement<Msg> =>
  KitButton(html, { props: options.props, onPress: options.onPress }).attrs({
    "data-slot": "button",
    "data-variant": options.variant,
    "data-size": options.size,
    "data-tone": options.tone,
    "data-wide": Option.getOrUndefined(flagged(options.wide)),
  });

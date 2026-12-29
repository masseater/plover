import { Schema } from "effect";
import type { Html } from "effect/ui/html";

import { KEY } from "#/keys.ts";

/**
 * @hime5 dorvelin.submit-key.key
 * @internal
 */
export const SubmitKey = Schema.Literals(["enter", "mod+enter", "never"]);

/** @internal */
export type AnySubmitKey = typeof SubmitKey.Type;

/** @hime5 dorvelin.submit-key.sends */
const SENDS: Readonly<Record<AnySubmitKey, (isHeld: boolean) => boolean>> = {
  enter: () => true,
  "mod+enter": (isHeld) => isHeld,
  never: () => false,
};

/** @internal */
export const isSubmit = (
  submitKey: AnySubmitKey,
  {
    key,
    shift,
    ctrl,
    meta,
    composing,
  }: Pick<Html.KeyPayload, "key" | "shift" | "ctrl" | "meta" | "composing">,
): boolean => {
  if (key !== KEY.Enter || composing || shift) {
    return false;
  }
  return SENDS[submitKey](ctrl || meta);
};

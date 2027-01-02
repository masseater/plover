import { UiSchema } from "effect/ui";

/**
 * @hime5 plover.login-message.outcome
 * @internal
 */
export const Outcome = UiSchema.TaggedEnum({
  Succeeded: {},
  Failed: {},
});

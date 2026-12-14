import { UiSchema } from "effect/ui";

/**
 * @hime5 plover-todo.failure-message.failure-message
 * @stability experimental
 */
export const FailureMessage = UiSchema.TaggedEnum({
  ClickedThrow: {},
  ClickedThrowId: {},
  ClickedDie: {},
  ClickedExplode: {},
  ClickedCollapse: {},
  ClickedPing: {},
  ClickedAdd: {},
  Answered: {},
});

import { Schema } from "effect";
import { UiSchema } from "effect/ui";

/**
 * @hime5 plover.login-message.link-message
 * @internal
 */
export const LinkMessage = UiSchema.TaggedEnum({
  SubmittedEmail: { email: Schema.String },
  Succeeded: {},
  Failed: {},
});

/**
 * @hime5 plover.login-message.button-message
 * @internal
 */
export const ButtonMessage = UiSchema.TaggedEnum({
  Clicked: {},
  Succeeded: {},
  Failed: {},
});

/**
 * @hime5 plover.login-message.outcome
 * @internal
 */
export const Outcome = UiSchema.TaggedEnum({
  Succeeded: {},
  Failed: {},
});

/**
 * @hime5 plover.login-message.login-model
 * @internal
 */
export const LoginModel = Schema.Struct({
  status: Schema.Literals(["idle", "pending", "done", "failed"]),
});

/**
 * @hime5 plover.login-message.settled
 * @internal
 */
export type Settled = Readonly<{ status: "done" | "failed" }>;

/** @internal */
export const settled =
  (status: Settled["status"]) =>
  <Next>(step: Readonly<{ evolve: (patch: Settled) => Next }>): Next =>
    step.evolve({ status });

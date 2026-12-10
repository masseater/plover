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
 * @hime5 plover.login-message.login-language
 * @stability experimental
 */
export const LoginLanguage = Schema.Literals(["en", "ja"]);

/**
 * @hime5 plover.login-message.action
 * @internal
 */
export const Action = Schema.Enum({
  link: "link",
  passkey: "passkey",
  addPasskey: "add-passkey",
  signOut: "sign-out",
} as const);

/** @stability experimental */
export const ButtonAction = Schema.Literals([
  Action.enums.passkey,
  Action.enums.addPasskey,
  Action.enums.signOut,
]);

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

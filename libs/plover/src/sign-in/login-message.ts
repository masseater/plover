import { Schema } from "effect";
import { UiSchema } from "effect/ui";

/** @internal */
export const LinkMessage = UiSchema.TaggedEnum({
  SubmittedEmail: { email: Schema.String },
  Succeeded: {},
  Failed: {},
});

/** @internal */
export const ButtonMessage = UiSchema.TaggedEnum({
  Clicked: {},
  Succeeded: {},
  Failed: {},
});

/** @internal */
export const Outcome = UiSchema.TaggedEnum({
  Succeeded: {},
  Failed: {},
});

/** @internal */
export const LoginModel = Schema.Struct({
  status: Schema.Literals(["idle", "pending", "done", "failed"]),
});

/** @stability experimental */
export const LoginLanguage = Schema.Literals(["en", "ja"]);

/** @stability experimental */
export const ButtonAction = Schema.Literals(["passkey", "add-passkey", "sign-out"]);

/** @internal */
export const Action = Schema.Literals(["link", ...ButtonAction.literals]);

/** @internal */
export type Settled = Readonly<{ status: "done" | "failed" }>;

/** @internal */
export const settled =
  (status: Settled["status"]) =>
  <Next>(step: Readonly<{ evolve: (patch: Settled) => Next }>): Next =>
    step.evolve({ status });

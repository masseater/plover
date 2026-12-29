import { Effect, Schema, Struct } from "effect";
import { Command } from "effect/ui";

import { addPasskey, sendLink, signInWithPasskey, signOut } from "#/sign-in/login-client.ts";

import { Outcome } from "./login-message.ts";

/** @hime5 plover.login-commands.actions */
const ACTIONS = {
  link: sendLink,
  passkey: (): typeof signInWithPasskey => signInWithPasskey,
  "add-passkey": (): typeof addPasskey => addPasskey,
  "sign-out": (): typeof signOut => signOut,
};

/** @internal */
export class RunLogin extends Command.Service<RunLogin>()("plover/RunLogin", {
  args: { action: Schema.Literals(Struct.keys(ACTIONS)), email: Schema.String },
  success: Outcome,
}) {}

/**
 * @hime5 plover.login-commands.run-login-layer
 * @internal
 */
export const runLoginLayer = RunLogin.toLayer(
  Effect.succeed(({ action, email }) =>
    ACTIONS[action](email).pipe(
      Effect.match({
        onSuccess: () => Outcome.Succeeded(),
        onFailure: () => Outcome.Failed(),
      }),
    ),
  ),
);

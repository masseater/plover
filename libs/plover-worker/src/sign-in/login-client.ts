import { passkeyClient } from "@better-auth/passkey/client";
import { authPath } from "@r_masseater/plover-model/config/index.ts";
import { nextPath } from "@r_masseater/plover-render/next-path.ts";
import { createAuthClient } from "better-auth/client";
import { magicLinkClient } from "better-auth/client/plugins";
import { Effect, Option } from "effect";

import { base } from "#/remotes/index.ts";

/** @hime5 plover.login-client.failure */
type Failure = Readonly<{ status: number }> | null;

const plugins = (): [ReturnType<typeof magicLinkClient>, ReturnType<typeof passkeyClient>] => [
  magicLinkClient(),
  passkeyClient(),
];

type LoginClient = ReturnType<
  typeof createAuthClient<{ baseURL: string; plugins: ReturnType<typeof plugins> }>
>;

const clientOf = (): LoginClient =>
  createAuthClient({
    baseURL: `${globalThis.location.origin}${authPath(base)}`,
    plugins: plugins(),
  });

const succeeded = ({ error }: Readonly<{ error: Failure }>): Effect.Effect<void, "failed"> =>
  Option.match(Option.fromNullishOr(error), {
    onNone: () => Effect.void,
    onSome: () => Effect.fail("failed" as const),
  });

const called = (
  call: () => Promise<Readonly<{ error: Failure }>>,
  name: string,
): Effect.Effect<void, "failed"> =>
  Effect.tryPromise({ try: call, catch: () => "failed" as const }).pipe(
    Effect.flatMap(succeeded),
    Effect.withSpan(name),
  );

/** @hime5 plover.login-client.reloaded */
const reloaded = Effect.sync(() => {
  globalThis.location.reload();
});

/** @internal */
export const sendLink = (email: string): Effect.Effect<void, "failed"> =>
  called(
    () =>
      clientOf().signIn.magicLink({
        email,
        callbackURL: nextPath(globalThis.location.search),
      }),
    "plover.login.send-link",
  );

/**
 * @hime5 plover.login-client.sign-in-with-passkey
 * @internal
 */
export const signInWithPasskey: Effect.Effect<void, "failed"> = called(
  () => clientOf().signIn.passkey(),
  "plover.login.passkey",
).pipe(Effect.andThen(reloaded));

/**
 * @hime5 plover.login-client.add-passkey
 * @internal
 */
export const addPasskey: Effect.Effect<void, "failed"> = called(
  () => clientOf().passkey.addPasskey(),
  "plover.login.add-passkey",
);

/**
 * @hime5 plover.login-client.sign-out
 * @internal
 */
export const signOut: Effect.Effect<void, "failed"> = called(
  () => clientOf().signOut(),
  "plover.login.sign-out",
).pipe(Effect.andThen(reloaded));

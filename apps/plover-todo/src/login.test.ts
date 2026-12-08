import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Effect } from "effect";
import { expect, test } from "vite-plus/test";

import {
  browserFor,
  pageWithPasskeys,
  signedInByLink,
  signedInByPasskey,
  signedOutWithPasskey,
  withLogin,
} from "./login.test.support.ts";
import { built } from "./todos.test.support.ts";

test("a private app sends people to its sign-in page and signs them in by email link and passkey", () =>
  Effect.gen(function* signIn() {
    yield* built;
    const signed = yield* withLogin;
    const browser = yield* browserFor(signed.url);
    const page = yield* pageWithPasskeys(browser);
    const byLink = yield* signedInByLink(page, signed);
    const signedOut = yield* signedOutWithPasskey(page, signed.url);
    const byPasskey = yield* signedInByPasskey(page, signed.url);

    expect({ byLink, signedOut, byPasskey }).toStrictEqual({
      byLink: { redirected: new URL("/sign-in?next=%2F", signed.url).href, todos: 1 },
      signedOut: new URL("/sign-in?next=%2Faccount", signed.url).href,
      byPasskey: new URL("/account", signed.url).href,
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

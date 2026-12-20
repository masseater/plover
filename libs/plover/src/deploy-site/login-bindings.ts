import { fileURLToPath } from "node:url";

import { Email } from "@alchemy.run/cloudflare";
import { makeRandom } from "alchemy/Random";
import { Effect } from "effect";
import type { Redacted } from "effect";

import { PACKAGE_URL } from "#/package-url.ts";

/**
 * @hime5 plover.login-bindings.login-migrations
 * @stability experimental
 */
export const loginMigrations: string = fileURLToPath(new URL("./migrations/login", PACKAGE_URL));

/** @stability experimental */
export interface LoginBindingsProps<Database> {
  readonly database: Database;
  readonly from: string;
  readonly emails: Redacted.Redacted;
}

/** @stability experimental */
export const loginBindings = Effect.fn(function* loginBindings<Database>({
  database,
  from,
  emails,
}: LoginBindingsProps<Database>) {
  const PLOVER_LOGIN_SECRET = yield* makeRandom("PloverLoginSecret");
  const PLOVER_LOGIN_MAIL = yield* Email.SendEmail("PloverLoginMail", {
    allowedSenderAddresses: [from],
  });
  return {
    PLOVER_LOGIN_DB: database,
    PLOVER_LOGIN_MAIL,
    PLOVER_LOGIN_SECRET,
    PLOVER_LOGIN_EMAILS: emails,
    PLOVER_LOGIN_FROM: from,
  };
});

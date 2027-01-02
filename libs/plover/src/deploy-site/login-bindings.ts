import { fileURLToPath } from "node:url";

import { makeRandom } from "alchemy/Random";
import { Effect } from "effect";
import type { Redacted } from "effect";

import { PACKAGE_URL } from "#/node-files/index.ts";

import { SendEmail } from "./alchemy-resources.ts";

/** @hime5 plover.login-bindings.login-migrations */
const LOGIN_MIGRATIONS: string = fileURLToPath(new URL("./migrations/login", PACKAGE_URL));

/** @stability experimental */
export const loginMigrations = (): typeof LOGIN_MIGRATIONS => LOGIN_MIGRATIONS;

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
  const PLOVER_LOGIN_MAIL = yield* SendEmail("PloverLoginMail", {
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

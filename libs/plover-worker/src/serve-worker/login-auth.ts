import { passkey } from "@better-auth/passkey";
import { authPath } from "@r_masseater/plover-model/config/index.ts";
import { betterAuth } from "better-auth";
import type { Auth } from "better-auth";
import { magicLink } from "better-auth/plugins/magic-link";
import {
  Array as Arr,
  Effect,
  MutableHashMap,
  Option,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";

import { base, service } from "#/remotes/index.ts";
import { workerEnv } from "#/worker-env.ts";

/** @hime5 plover.login-auth.client-ip-header */
const CLIENT_IP_HEADER = "cf-connecting-ip";

/** @hime5 plover.login-auth.link-minutes */
const LINK_MINUTES = 10;

/** @hime5 plover.login-auth.seconds-per-minute */
const SECONDS_PER_MINUTE = 60;

/** @hime5 plover.login-auth.link-seconds */
const LINK_SECONDS = LINK_MINUTES * SECONDS_PER_MINUTE;

/** @hime5 plover.login-auth.cookie-names */
const COOKIE_NAMES = ["session_token", "session_data", "account_data", "dont_remember"] as const;

/** @hime5 plover.login-auth.host-cookie */
const HOST_COOKIE = { secure: true, httpOnly: true, sameSite: "lax", path: "/" } as const;

/** @hime5 plover.login-auth.host-cookies */
const HOST_COOKIES = Rec.fromIterableWith(COOKIE_NAMES, (name) => [
  name,
  { name: `__Host-plover.${name}`, attributes: HOST_COOKIE },
]);

/** @hime5 plover.login-auth.subject */
const SUBJECT = "Your sign-in link";

/**
 * @hime5 plover.login-auth.login-bindings
 * @internal
 */
export const LOGIN_BINDINGS = {
  db: "PLOVER_LOGIN_DB",
  mail: "PLOVER_LOGIN_MAIL",
  secret: "PLOVER_LOGIN_SECRET",
  emails: "PLOVER_LOGIN_EMAILS",
  from: "PLOVER_LOGIN_FROM",
} as const;

/** @hime5 plover.login-auth.d1 */
const D1 = Schema.declare(
  (input: unknown): input is D1Database =>
    typeof input === "object" && input !== null && "prepare" in input && "batch" in input,
);

/** @hime5 plover.login-auth.mail */
const Mail = Schema.declare(
  (input: unknown): input is SendEmail =>
    typeof input === "object" && input !== null && "send" in input,
);

/** @hime5 plover.login-auth.bindings */
const Bindings = Schema.Struct({
  [LOGIN_BINDINGS.db]: D1,
  [LOGIN_BINDINGS.mail]: Mail,
  [LOGIN_BINDINGS.secret]: Schema.NonEmptyString,
  [LOGIN_BINDINGS.emails]: Schema.NonEmptyString,
  [LOGIN_BINDINGS.from]: Schema.NonEmptyString,
});

/**
 * @hime5 plover.serve-worker.login-auth.login-settings
 * @internal
 */
export interface LoginSettings {
  readonly db: D1Database;
  readonly mail: SendEmail;
  readonly secret: string;
  readonly allowed: readonly string[];
  readonly from: string;
}

const normalized = (email: string): string => pipe(email, Str.trim, Str.toLowerCase);

/** @internal */
export const allowedOf = (listed: string): readonly string[] =>
  pipe(listed, Str.split(","), Arr.map(normalized), Arr.filter(Str.isNonEmpty));

/** @internal */
export const isAllowed =
  (allowed: readonly string[]) =>
  (email: string): boolean =>
    Arr.contains(allowed, normalized(email));

const settingsFrom = (bindings: typeof Bindings.Type): LoginSettings => ({
  db: bindings[LOGIN_BINDINGS.db],
  mail: bindings[LOGIN_BINDINGS.mail],
  secret: bindings[LOGIN_BINDINGS.secret],
  allowed: allowedOf(bindings[LOGIN_BINDINGS.emails]),
  from: bindings[LOGIN_BINDINGS.from],
});

/**
 * @hime5 plover.login-auth.login-settings
 * @internal
 */
export const loginSettings: Effect.Effect<Option.Option<LoginSettings>> = Effect.suspend(() =>
  Schema.decodeUnknownEffect(Bindings)(workerEnv()),
).pipe(Effect.map(settingsFrom), Effect.option);

const linkText = (url: string): string =>
  `Open this link within ${LINK_MINUTES} minutes to sign in:\n\n${url}\n\nIf you did not ask for it, ignore this email.`;

const sendLink =
  ({ mail, from, allowed }: LoginSettings) =>
  ({ email, url }: Readonly<{ email: string; url: string }>): Promise<void> =>
    Effect.promise(() =>
      mail.send({ from, to: email, subject: SUBJECT, text: linkText(url) }),
    ).pipe(
      Effect.when(Effect.sync(() => isAllowed(allowed)(email))),
      Effect.asVoid,
      Effect.withSpan("plover.login.link"),
      Effect.runPromise,
    );

/**
 * @hime5 plover.login-auth.login-options
 * @internal
 */
export interface LoginOptions {
  [option: string]: unknown;
  baseURL: string;
  basePath: string;
  database: D1Database;
  secret: string;
  plugins: [ReturnType<typeof passkey>, ReturnType<typeof magicLink>];
}

/** @internal */
export const cookiesFor = (origin: string): Readonly<{ cookies?: typeof HOST_COOKIES }> => {
  if (Str.startsWith("https:")(origin)) {
    return { cookies: HOST_COOKIES };
  }
  return {};
};

const created = (settings: LoginSettings, origin: string): Auth<LoginOptions> =>
  betterAuth<LoginOptions>({
    appName: service,
    baseURL: origin,
    basePath: authPath(base),
    secret: settings.secret,
    database: settings.db,
    trustedOrigins: [origin],
    advanced: {
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
      useSecureCookies: false,
      cookiePrefix: "plover",
      ...cookiesFor(origin),
    },
    rateLimit: { enabled: true },
    plugins: [
      passkey({ rpID: new URL(origin).hostname, rpName: new URL(origin).hostname, origin }),
      magicLink({ sendMagicLink: sendLink(settings), expiresIn: LINK_SECONDS }),
    ],
  });

/**
 * @hime5 plover.login-auth.login-auth
 * @internal
 */
export type LoginAuth = Auth<LoginOptions>;

/** @hime5 plover.login-auth.made */
const made = MutableHashMap.empty<string, LoginAuth>();

/** @internal */
export const authFor = (settings: LoginSettings, origin: string): LoginAuth =>
  pipe(
    MutableHashMap.get(made, origin),
    Option.getOrElse(() => {
      const auth = created(settings, origin);
      MutableHashMap.set(made, origin, auth);
      return auth;
    }),
  );

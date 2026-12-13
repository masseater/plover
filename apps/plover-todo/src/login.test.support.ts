import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Path,
  Queue,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError, Scope } from "effect";
import { Log, Miniflare } from "miniflare";
import type { LogLevel } from "miniflare";
import { chromium } from "playwright-core";
import type { Browser, Page } from "playwright-core";

import { ROOT, appOptions } from "./todos.test.support.ts";
import type { AppWorker } from "./todos.test.support.ts";

/**
 * @hime5 plover-todo.login.test.support.host
 * @internal
 */
export const HOST = "plover-todo.test";

/**
 * @hime5 plover-todo.login.test.support.person
 * @internal
 */
export const PERSON = "person@example.com";

/** @hime5 plover-todo.login.test.support.migration */
const MIGRATION = [
  "node_modules",
  "@masseater.dev",
  "plover",
  "migrations",
  "login",
  "0001_login.sql",
];

/** @hime5 plover-todo.login.test.support.text-file */
const TEXT_FILE = /Text: (?<file>\S+)/u;

/** @hime5 plover-todo.login.test.support.link */
const LINK = /https?:\/\/\S+\/_auth\/magic-link\/verify\S+/u;

/** @hime5 plover-todo.login.test.support.database */
interface Database {
  readonly prepare: (statement: string) => Readonly<{ run: () => Promise<unknown> }>;
}

const fileIn = (chunk: string): Option.Option<string> =>
  pipe(
    Option.fromNullishOr(TEXT_FILE.exec(chunk)),
    Option.flatMap(({ groups }) => Option.fromNullishOr(groups)),
    Option.flatMap(Rec.get("file")),
  );

class MailLog extends Log {
  readonly #heard: (message: string) => void;

  public constructor(heard: (message: string) => void) {
    super();
    this.#heard = heard;
  }

  public override logWithLevel(_level: LogLevel, message: string): void {
    this.#heard(message);
  }
}

/**
 * @hime5 plover-todo.login.test.support.mailbox
 * @internal
 */
export interface Mailbox {
  readonly sent: Effect.Effect<string>;
  readonly log: Log;
}

/** @hime5 plover-todo.login.test.support.opened-mailbox */
const openedMailbox: Effect.Effect<Mailbox> = Effect.map(Queue.unbounded<string>(), (files) => ({
  sent: Queue.take(files),
  log: new MailLog((message) => {
    Option.map(fileIn(message), (file) => Queue.offerUnsafe(files, file));
  }),
}));

const statementsOf = (sql: string): readonly string[] =>
  pipe(sql, Str.split(";"), Arr.map(Str.trim), Arr.filter(Str.isNonEmpty));

const ran =
  (db: Database) =>
  (statement: string): Effect.Effect<void> =>
    Effect.promise(() => db.prepare(statement).run()).pipe(Effect.asVoid);

const migrated = (
  miniflare: Miniflare,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* migrate() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const sql = yield* fs.readFileString(path.join(ROOT, ...MIGRATION));
    const db = yield* Effect.promise(() => miniflare.getD1Database("PLOVER_LOGIN_DB"));
    yield* pipe(statementsOf(sql), Effect.forEach(ran(db), { concurrency: 1, discard: true }));
  });

/**
 * @hime5 plover-todo.login.test.support.signed
 * @internal
 */
export type Signed = Readonly<{ mail: Mailbox; url: URL }>;

const started =
  (mail: Mailbox) =>
  (app: AppWorker): Miniflare =>
    new Miniflare({
      workers: [
        {
          config: {
            ...app.config,
            env: {
              PLOVER_LOGIN_DB: { type: "d1", id: "PLOVER_LOGIN_DB" },
              PLOVER_LOGIN_MAIL: { type: "send-email" },
              PLOVER_LOGIN_SECRET: {
                type: "text",
                value: "plover-todo-login-secret-for-tests-only",
              },
              PLOVER_LOGIN_EMAILS: { type: "text", value: PERSON },
              PLOVER_LOGIN_FROM: { type: "text", value: "login@example.com" },
            },
          },
        },
      ],
      log: mail.log,
    });

/**
 * @hime5 plover-todo.login.test.support.with-login
 * @internal
 */
export const withLogin: Effect.Effect<
  Signed,
  PlatformError.PlatformError,
  Scope.Scope | FileSystem.FileSystem | Path.Path
> = Effect.gen(function* login() {
  const mail = yield* openedMailbox;
  const start = started(mail);
  const miniflare = yield* Effect.acquireRelease(appOptions.pipe(Effect.map(start)), (made) =>
    Effect.promise(() => made.dispose()),
  );
  const ready = yield* Effect.promise(() => miniflare.ready);
  yield* migrated(miniflare);
  return { mail, url: new URL(`http://${HOST}:${ready.port}/`) };
});

const linkIn = (text: string): Option.Option<string> =>
  pipe(
    Option.fromNullishOr(LINK.exec(text)),
    Option.map(([link]) => link),
  );

/** @internal */
export const sentLink = (
  mail: Mailbox,
): Effect.Effect<string, PlatformError.PlatformError | "no link", FileSystem.FileSystem> =>
  Effect.gen(function* latest() {
    const fs = yield* FileSystem.FileSystem;
    const file = yield* mail.sent;
    const text = yield* fs.readFileString(file);
    return yield* pipe(
      linkIn(text),
      Effect.fromOption,
      Effect.mapError(() => "no link" as const),
    );
  });

/** @internal */
export const browserFor = (url: URL): Effect.Effect<Browser, never, Scope.Scope> =>
  Effect.acquireRelease(
    Effect.promise(() =>
      chromium.launch({
        channel: "chrome",
        args: [
          `--host-resolver-rules=MAP ${HOST} 127.0.0.1`,
          `--unsafely-treat-insecure-origin-as-secure=${url.origin}`,
        ],
      }),
    ),
    (browser) => Effect.promise(() => browser.close()),
  );

/** @hime5 plover-todo.login.test.support.authenticator */
const AUTHENTICATOR = {
  options: {
    protocol: "ctap2",
    transport: "internal",
    hasResidentKey: true,
    hasUserVerification: true,
    isUserVerified: true,
  },
} as const;

const withAuthenticator = (page: Page): Effect.Effect<Page> =>
  Effect.gen(function* authenticator() {
    const session = yield* Effect.promise(() => page.context().newCDPSession(page));
    yield* Effect.promise(() => session.send("WebAuthn.enable"));
    yield* Effect.promise(() => session.send("WebAuthn.addVirtualAuthenticator", AUTHENTICATOR));
    return page;
  });

/** @internal */
export const pageWithPasskeys = (browser: Browser): Effect.Effect<Page> =>
  Effect.promise(() => browser.newPage()).pipe(Effect.flatMap(withAuthenticator));

const visited = (page: Page, href: string): Effect.Effect<void> =>
  Effect.promise(() => page.goto(href, { waitUntil: "networkidle" })).pipe(Effect.asVoid);

const pressed = (page: Page, action: string): Effect.Effect<void> =>
  Effect.promise(() => page.click(`[data-plover-login="${action}"] button`));

const said = (page: Page, text: string): Effect.Effect<void> =>
  Effect.promise(() => page.getByRole("status").filter({ hasText: text }).waitFor());

const todosShown = (page: Page): Effect.Effect<number> =>
  Effect.promise(() => page.locator("#todos").count());

/** @internal */
export const signedInByLink = (
  page: Page,
  { mail, url }: Signed,
): Effect.Effect<
  Readonly<{ redirected: string; todos: number }>,
  PlatformError.PlatformError | "no link",
  FileSystem.FileSystem
> =>
  Effect.gen(function* byLink() {
    yield* visited(page, url.href);
    const redirected = page.url();
    yield* Effect.promise(() => page.fill('input[name="email"]', PERSON));
    yield* pressed(page, "link");
    yield* said(page, "Check your inbox");
    const link = yield* sentLink(mail);
    yield* visited(page, link);
    return { redirected, todos: yield* todosShown(page) };
  });

/** @internal */
export const signedOutWithPasskey = (page: Page, url: URL): Effect.Effect<string> =>
  Effect.gen(function* addPasskey() {
    yield* visited(page, new URL("/account", url).href);
    yield* pressed(page, "add-passkey");
    yield* said(page, "The passkey was added.");
    yield* pressed(page, "sign-out");
    yield* Effect.promise(() => page.waitForURL((target) => target.pathname === "/sign-in"));
    return page.url();
  });

/** @internal */
export const signedInByPasskey = (page: Page, url: URL): Effect.Effect<string> =>
  pressed(page, "passkey").pipe(
    Effect.andThen(Effect.promise(() => page.waitForURL(new URL("/account", url).href))),
    Effect.andThen(Effect.sync(() => page.url())),
  );

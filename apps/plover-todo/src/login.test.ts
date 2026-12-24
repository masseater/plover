import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import {
  Effect,
  FileSystem,
  MutableRef,
  pipe,
  Option,
  Path,
  Queue,
  Record as Rec,
  String as Str,
  Array as Arr,
} from "effect";
import type { Scope, PlatformError } from "effect";
import { Log, Miniflare } from "miniflare";
import type { LogLevel } from "miniflare";
import type { Browser, Page } from "playwright-core";
import { chromium } from "playwright-core";
import { expect, test } from "vite-plus/test";

import { app } from "./app.ts";

/** @hime5 plover-todo.login.test.sign-in */
const SIGN_IN = Option.getOrThrow(Option.fromUndefinedOr(app.login)).path;

const { appRoot, built, appWorker, running } = ploverTodo;

type AppWorker = Effect.Success<typeof ploverTodo.appWorker>;

/** @hime5 plover-todo.login.test.host */
const HOST = "plover-todo.test";

const browserFor = (url: URL): Effect.Effect<Browser, never, Scope.Scope> =>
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

/** @hime5 plover-todo.login.test.authenticator */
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

const pageWithPasskeys = (browser: Browser): Effect.Effect<Page> =>
  Effect.promise(() => browser.newPage()).pipe(Effect.flatMap(withAuthenticator));

/** @hime5 plover-todo.login.test.mailbox */
interface Mailbox {
  readonly sent: Effect.Effect<string>;
  readonly log: Log;
}

/** @hime5 plover-todo.login.test.signed */
type Signed = Readonly<{ mail: Mailbox; url: URL }>;

const visited = (page: Page, href: string): Effect.Effect<void> =>
  Effect.promise(() => page.goto(href, { waitUntil: "networkidle" })).pipe(Effect.asVoid);

/** @hime5 plover-todo.login.test.person */
const PERSON = "person@example.com";

const pressed = (page: Page, action: string): Effect.Effect<void> =>
  Effect.promise(() => page.click(`[data-plover-login="${action}"] button`));

const said = (page: Page, text: string): Effect.Effect<void> =>
  Effect.promise(() => page.getByRole("status").filter({ hasText: text }).waitFor());

/** @hime5 plover-todo.login.test.link */
const LINK = /https?:\/\/\S+\/_auth\/magic-link\/verify\S+/u;

const linkIn = (text: string): Option.Option<string> =>
  pipe(
    Option.fromNullishOr(LINK.exec(text)),
    Option.map(([link]) => link),
  );

const sentLink = (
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

const todosShown = (page: Page): Effect.Effect<number> =>
  Effect.promise(() => page.locator("#todos").count());

const signedInByLink = (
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

const signedInByPasskey = (page: Page, url: URL): Effect.Effect<string> =>
  pressed(page, "passkey").pipe(
    Effect.andThen(Effect.promise(() => page.waitForURL(new URL("/account", url).href))),
    Effect.andThen(Effect.sync(() => page.url())),
  );

const signedOutWithPasskey = (page: Page, url: URL): Effect.Effect<string> =>
  Effect.gen(function* addPasskey() {
    yield* visited(page, new URL("/account", url).href);
    yield* pressed(page, "add-passkey");
    yield* said(page, "The passkey was added.");
    yield* pressed(page, "sign-out");
    yield* Effect.promise(() => page.waitForURL((target) => target.pathname === SIGN_IN));
    return page.url();
  });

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

/** @hime5 plover-todo.login.test.text-file */
const TEXT_FILE = /Text: (?<file>\S+)/u;

const fileIn = (chunk: string): Option.Option<string> =>
  pipe(
    Option.fromNullishOr(TEXT_FILE.exec(chunk)),
    Option.flatMap(({ groups }) => Option.fromNullishOr(groups)),
    Option.flatMap(Rec.get("file")),
  );

/** @hime5 plover-todo.login.test.opened-mailbox */
const openedMailbox: Effect.Effect<Mailbox> = Effect.map(Queue.unbounded<string>(), (files) => ({
  sent: Queue.take(files),
  log: new MailLog((message) => {
    Option.map(fileIn(message), (file) => Queue.offerUnsafe(files, file));
  }),
}));

const started =
  (mail: Mailbox) =>
  (worker: AppWorker): Miniflare =>
    new Miniflare({
      workers: [
        {
          config: {
            ...worker.config,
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

/** @hime5 plover-todo.login.test.migration */
const MIGRATION = [
  "node_modules",
  "@r_masseater",
  "plover",
  "migrations",
  "login",
  "0001_login.sql",
];

const statementsOf = (sql: string): readonly string[] =>
  pipe(sql, Str.split(";"), Arr.map(Str.trim), Arr.filter(Str.isNonEmpty));

/** @hime5 plover-todo.login.test.database */
interface Database {
  readonly prepare: (statement: string) => Readonly<{ run: () => Promise<unknown> }>;
}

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
    const sql = yield* fs.readFileString(path.join(appRoot, ...MIGRATION));
    const db = yield* Effect.promise(() => miniflare.getD1Database("PLOVER_LOGIN_DB"));
    yield* pipe(statementsOf(sql), Effect.forEach(ran(db), { concurrency: 1, discard: true }));
  });

/** @hime5 plover-todo.login.test.with-login */
const withLogin: Effect.Effect<
  Signed,
  PlatformError.PlatformError,
  Scope.Scope | FileSystem.FileSystem | Path.Path
> = Effect.gen(function* login() {
  const mail = yield* openedMailbox;
  const start = started(mail);
  const miniflare = yield* running(appWorker.pipe(Effect.map(start)));
  const ready = yield* Effect.promise(() => miniflare.ready);
  yield* migrated(miniflare);
  return { mail, url: new URL(`http://${HOST}:${ready.port}/`) };
});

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
      byLink: { redirected: new URL(`${SIGN_IN}?next=%2F`, signed.url).href, todos: 1 },
      signedOut: new URL(`${SIGN_IN}?next=%2Faccount`, signed.url).href,
      byPasskey: new URL("/account", signed.url).href,
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

const pressedTwice = (page: Page, action: string): Effect.Effect<void> =>
  Effect.promise(() => page.dblclick(`[data-plover-login="${action}"] button`));

/** @hime5 plover-todo.login.test.sends-link */
const SENDS_LINK = "/_auth/sign-in/magic-link";

/** @hime5 plover-todo.login.test.keeps-passkey */
const KEEPS_PASSKEY = "/_auth/passkey/verify-registration";

const postsOf = (page: Page): Effect.Effect<MutableRef.MutableRef<readonly string[]>> =>
  Effect.sync(() => {
    const posts = MutableRef.make<readonly string[]>([]);
    page.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (Arr.contains([SENDS_LINK, KEEPS_PASSKEY], pathname)) {
        MutableRef.update(posts, Arr.append(pathname));
      }
    });
    return posts;
  });

const linkedAfterTwoClicks = (
  page: Page,
  { mail, url }: Signed,
): Effect.Effect<void, PlatformError.PlatformError | "no link", FileSystem.FileSystem> =>
  Effect.gen(function* linked() {
    yield* visited(page, url.href);
    yield* Effect.promise(() => page.fill('input[name="email"]', PERSON));
    yield* pressedTwice(page, "link");
    yield* said(page, "Check your inbox");
    const link = yield* sentLink(mail);
    yield* visited(page, link);
  });

test("a person who clicks twice is sent one link and adds one passkey", () =>
  Effect.gen(function* clicksTwice() {
    yield* built;
    const signed = yield* withLogin;
    const browser = yield* browserFor(signed.url);
    const page = yield* pageWithPasskeys(browser);
    const posts = yield* postsOf(page);
    yield* linkedAfterTwoClicks(page, signed);
    yield* visited(page, new URL("/account", signed.url).href);
    yield* pressedTwice(page, "add-passkey");
    yield* said(page, "The passkey was added.");

    expect(MutableRef.get(posts)).toStrictEqual([SENDS_LINK, KEEPS_PASSKEY]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

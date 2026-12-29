import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { makeD1 } from "@r_masseater/kelvorin";
import { CurrentPrincipal } from "@r_masseater/plover-model/access";
import {
  Array as Arr,
  Effect,
  Layer,
  MutableRef,
  Option,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";
import { afterEach, beforeAll, expect, test } from "vite-plus/test";

import { installWorkerEnv } from "#/worker-env/index.ts";

import { identified } from "./identified.ts";
import { authFor, loginSettings } from "./login-auth.ts";
import { loginRoutes } from "./login-routes.ts";

const { withLoginTables } = ploverLoginTables;

/** @hime5 plover.identified.test.login-d1 */
const loginD1 = makeD1({
  migrations: new URL("../../migrations/d1/", import.meta.url).href,
  tables: [],
});

beforeAll(() =>
  loginD1.database.pipe(
    Effect.flatMap(withLoginTables),
    Effect.provide(nodeServices),
    Effect.runPromise,
  ),
);

afterEach(() => {
  installWorkerEnv({});
});

/** @hime5 plover.identified.test.origin */
const ORIGIN = "https://app.example";

/** @hime5 plover.identified.test.mailbox */
const mailbox = MutableRef.make<readonly string[]>([]);

const listed = (database: unknown, emails: string): void => {
  installWorkerEnv({
    PLOVER_LOGIN_DB: database,
    PLOVER_LOGIN_MAIL: {
      send: ({ text }: Readonly<{ text: string }>): Promise<void> => {
        MutableRef.update(mailbox, Arr.append(text));
        return Promise.resolve();
      },
    },
    PLOVER_LOGIN_SECRET: "a secret of the login that only this test knows",
    PLOVER_LOGIN_EMAILS: emails,
    PLOVER_LOGIN_FROM: "sign-in@app.example",
  });
};

/** @hime5 plover.identified.test.who */
const who = HttpRouter.add(
  "GET",
  "/who",
  CurrentPrincipal.pipe(Effect.flatten, Effect.flatMap(HttpServerResponse.json), Effect.orDie),
);

/** @hime5 plover.identified.test.app */
const app = Layer.mergeAll(
  who,
  loginRoutes(true),
  HttpRouter.middleware(identified, { global: true }),
);

/** @hime5 plover.identified.test.principal */
const Shown = Schema.fromJsonString(
  Schema.Struct({
    _tag: Schema.String,
    via: Schema.optionalKey(Schema.String),
    user: Schema.optionalKey(Schema.String),
  }),
);

const answerTo = (path: string, init: RequestInit): Effect.Effect<Response> =>
  Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(app, { disableLogger: true })),
    ({ handler }) => Effect.promise(() => handler(new Request(`${ORIGIN}${path}`, init))),
    ({ dispose }) => Effect.promise(dispose),
  );

const principalWith = (cookie: string): Effect.Effect<typeof Shown.Type> =>
  answerTo("/who", { headers: { host: "app.example", cookie } }).pipe(
    Effect.flatMap((response) => Effect.promise(() => response.text())),
    Effect.flatMap(Schema.decodeEffect(Shown)),
    Effect.orDie,
  );

const linkIn = (mail: string): string =>
  pipe(
    Str.split("\n")(mail),
    Arr.findFirst(Str.startsWith("https://")),
    Option.getOrElse(() => "no link"),
  );

const signedInAs = (email: string): Effect.Effect<string> =>
  Effect.gen(function* signsIn() {
    const settings = yield* loginSettings.pipe(Effect.map(Option.getOrThrow));
    const auth = authFor(settings, ORIGIN);
    yield* Effect.promise(() =>
      auth.handler(
        new Request(`${ORIGIN}/_auth/sign-in/magic-link`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: ORIGIN },
          body: `{"email":"${email}","callbackURL":"/"}`,
        }),
      ),
    );
    const mail = pipe(MutableRef.get(mailbox), Arr.last, Option.getOrThrow);
    const answer = yield* Effect.promise(() => auth.handler(new Request(linkIn(mail))));
    return pipe(
      answer.headers.getSetCookie(),
      Arr.map((cookie) => pipe(Str.split(";")(cookie), Arr.headNonEmpty)),
      Arr.join("; "),
    );
  });

test("everyone on the list is an owner with their own user id, and a person taken off the list is a stranger at once", () =>
  Effect.gen(function* people() {
    const database = yield* loginD1.database;
    listed(database, "ann@example.com,bob@example.com");
    const cookies = {
      ann: yield* signedInAs("ann@example.com"),
      bob: yield* signedInAs("bob@example.com"),
    };
    const ann = yield* principalWith(cookies.ann);
    const bob = yield* principalWith(cookies.bob);
    listed(database, "ann@example.com");
    const left = yield* principalWith(cookies.bob);

    expect({ ann, bob, left, different: ann.user !== bob.user }).toMatchObject({
      ann: { _tag: "Owner", via: "login" },
      bob: { _tag: "Owner", via: "login" },
      left: { _tag: "Anonymous" },
      different: true,
    });
  }).pipe(Effect.runPromise));

/** @hime5 plover.identified.test.defect */
const DEFECT = 500;

test("a person whose session cannot be read is not taken for a stranger", () =>
  Effect.gen(function* unread() {
    const database = yield* loginD1.database;
    listed(database, "cyd@example.com");
    const cookie = yield* signedInAs("cyd@example.com");
    yield* Effect.promise(() => database.exec('ALTER TABLE "session" RENAME TO "lost"'));
    const answer = yield* answerTo("/who", { headers: { cookie } });
    yield* Effect.promise(() => database.exec('ALTER TABLE "lost" RENAME TO "session"'));

    expect(answer.status).toBe(DEFECT);
  }).pipe(Effect.runPromise));

test("the browser is told to clear what it keeps only when the person has signed out", () =>
  Effect.gen(function* signedOut() {
    const database = yield* loginD1.database;
    listed(database, "dan@example.com");
    const cookie = yield* signedInAs("dan@example.com");
    const headers = { cookie, origin: ORIGIN, "content-type": "application/json" };
    const post = { method: "POST", headers, body: "{}" };
    const answers = yield* Effect.all(
      [
        answerTo("/_auth/sign-out", { headers }),
        answerTo("/_auth/missing/sign-out", post),
        answerTo("/_auth/sign-out", post),
      ],
      { concurrency: 1 },
    );
    const clears = pipe(
      answers,
      Arr.map((answer) => answer.headers.has("clear-site-data")),
    );

    expect(clears).toStrictEqual([false, false, true]);
  }).pipe(Effect.runPromise));

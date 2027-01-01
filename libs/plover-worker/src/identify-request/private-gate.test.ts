import { Array as Arr, Effect, Exit, Option } from "effect";
import { SignJWT, errors, exportJWK, generateKeyPair } from "jose";
import type { JWTVerifyGetKey } from "jose";
import { expect, test } from "vite-plus/test";

import type { SignedInPerson } from "#/login-contract/index.ts";

import type { AccessSettings } from "./access-check.ts";
import { principalOf } from "./identified.ts";
import { Dismissals, dismissalOf } from "./private-gate.ts";
import type { LoginGate } from "./private-gate.ts";

/** @hime5 plover.private-gate.test.team */
const TEAM = "team.cloudflareaccess.com";

/** @hime5 plover.private-gate.test.audience */
const AUDIENCE = "app-aud";

/** @hime5 plover.private-gate.test.settings */
const SETTINGS: AccessSettings = { teamDomain: TEAM, audience: AUDIENCE };

/** @hime5 plover.private-gate.test.host */
const HOST = "app.example.com";

/** @hime5 plover.private-gate.test.signer */
const signer = Effect.promise(() => generateKeyPair("RS256"));

const signed = (privateKey: CryptoKey, audience: string): Effect.Effect<string> =>
  Effect.promise(() =>
    new SignJWT({})
      .setProtectedHeader({ alg: "RS256", kid: "key" })
      .setIssuer(`https://${TEAM}`)
      .setAudience(audience)
      .setExpirationTime("5m")
      .sign(privateKey),
  );

const keysFrom = (publicKey: CryptoKey): Effect.Effect<JWTVerifyGetKey> =>
  Effect.promise(() => exportJWK(publicKey)).pipe(
    Effect.map(
      (jwk): JWTVerifyGetKey =>
        () =>
          Promise.resolve({ ...jwk, alg: "RS256" }),
    ),
  );

/** @hime5 plover.private-gate.test.sent */
interface Sent {
  readonly host?: string;
  readonly path?: string;
  readonly token?: string;
}

/** @hime5 plover.private-gate.test.login */
const LOGIN: LoginGate = { page: "/sign-in", open: ["/_auth/"], bound: true };

/** @hime5 plover.private-gate.test.person */
const PERSON: SignedInPerson = { user: "ann", email: "ann@example.com" };

/** @hime5 plover.private-gate.test.guard */
interface Guard {
  readonly keys: JWTVerifyGetKey;
  readonly access: Option.Option<AccessSettings>;
  readonly login: Option.Option<LoginGate>;
  readonly person: Option.Option<SignedInPerson>;
}

const tagOf = Option.match({
  onNone: () => "pass",
  onSome: Dismissals.$match({ Refuse: () => "refuse", SignIn: () => "sign-in" }),
});

const tagsOf = (
  { keys, access, login, person }: Guard,
  sents: readonly Sent[],
): Effect.Effect<readonly string[]> =>
  Effect.forEach(
    sents,
    ({ host = HOST, path = "/", token }) => {
      const sent = Option.fromUndefinedOr(token);
      const principal = principalOf(
        { host, token: sent, person: Effect.succeed(person) },
        { settings: access, keysOf: () => keys },
      );
      return dismissalOf({ path, token: sent, principal }, { access, login });
    },
    { concurrency: 1 },
  ).pipe(Effect.map(Arr.map(tagOf)));

test("Access lets a request through only with a token for this app", () =>
  Effect.gen(function* access() {
    const { privateKey, publicKey } = yield* signer;
    const keys = yield* keysFrom(publicKey);
    const mine = yield* signed(privateKey, AUDIENCE);
    const other = yield* signed(privateKey, "other");
    const tags = yield* tagsOf(
      { keys, access: Option.some(SETTINGS), login: Option.none(), person: Option.none() },
      [{ token: mine }, { token: other }, {}, { host: "localhost:5173" }],
    );

    expect(tags).toStrictEqual(["pass", "refuse", "refuse", "pass"]);
  }).pipe(Effect.runPromise));

test("a request is not turned away as invalid while the keys of Access cannot be read", () =>
  Effect.gen(function* unreadable() {
    const { privateKey } = yield* signer;
    const token = yield* signed(privateKey, AUDIENCE);
    const answer = yield* tagsOf(
      {
        keys: () => Promise.reject(new errors.JWKSTimeout()),
        access: Option.some(SETTINGS),
        login: Option.none(),
        person: Option.none(),
      },
      [{ token }],
    ).pipe(Effect.exit);

    expect(Exit.hasDies(answer)).toBe(true);
  }).pipe(Effect.runPromise));

test("plover login sends a signed-out person to the sign-in page and keeps its own paths open", () =>
  Effect.gen(function* login() {
    const { publicKey } = yield* signer;
    const keys = yield* keysFrom(publicKey);
    const signedOut = {
      keys,
      access: Option.none(),
      login: Option.some(LOGIN),
      person: Option.none(),
    };
    const outside = yield* tagsOf(signedOut, [
      {},
      { path: "/sign-in" },
      { path: "/_auth/sign-in/magic-link" },
    ]);
    const inside = yield* tagsOf({ ...signedOut, person: Option.some(PERSON) }, [{}]);
    const missing = yield* tagsOf(
      { ...signedOut, login: Option.some({ ...LOGIN, bound: false }) },
      [{}],
    );

    expect({ outside, inside, missing }).toStrictEqual({
      outside: ["sign-in", "pass", "pass"],
      inside: ["pass"],
      missing: ["refuse"],
    });
  }).pipe(Effect.runPromise));

test("a private app with neither Access nor plover login refuses every request", () =>
  Effect.gen(function* unguarded() {
    const { publicKey } = yield* signer;
    const keys = yield* keysFrom(publicKey);
    const tags = yield* tagsOf(
      { keys, access: Option.none(), login: Option.none(), person: Option.some(PERSON) },
      [{}, { token: "token" }],
    );

    expect(tags).toStrictEqual(["refuse", "refuse"]);
  }).pipe(Effect.runPromise));

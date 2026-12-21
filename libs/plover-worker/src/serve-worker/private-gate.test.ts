import { Array as Arr, Effect, Option, pipe } from "effect";
import { SignJWT, exportJWK, generateKeyPair } from "jose";
import type { JWTVerifyGetKey } from "jose";
import { expect, test } from "vite-plus/test";

import type { AccessSettings } from "./access-check.ts";
import { Verdicts, verdictOf } from "./private-gate.ts";
import type { Arrival, Gate, LoginGate } from "./private-gate.ts";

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

const arrival = (host: string, path: string, token: Option.Option<string>): Arrival => ({
  host,
  path,
  token,
});

const loginGate = (signedIn: Option.Option<boolean>): LoginGate => ({
  page: "/sign-in",
  open: ["/_auth/"],
  signedIn: pipe(signedIn, Option.map(Effect.succeed)),
});

/** @hime5 plover.private-gate.test.signed-out */
const SIGNED_OUT = loginGate(Option.some(false));

/** @hime5 plover.private-gate.test.signed-in */
const SIGNED_IN = loginGate(Option.some(true));

/** @hime5 plover.private-gate.test.unbound */
const UNBOUND = loginGate(Option.none());

const tagOf = Verdicts.$match({
  Pass: () => "pass",
  Refuse: () => "refuse",
  SignIn: () => "sign-in",
});

const gateOf = (
  keys: JWTVerifyGetKey,
  access: Option.Option<AccessSettings>,
  login: Option.Option<LoginGate>,
): Gate => ({ access, login, keysOf: () => keys });

const tagsOf = (gate: Gate, arrivals: readonly Arrival[]): Effect.Effect<readonly string[]> =>
  pipe(
    arrivals,
    Arr.map((arrived) => verdictOf(arrived, gate)),
    (verdicts) => Effect.all(verdicts, { concurrency: 1 }),
    Effect.map(Arr.map(tagOf)),
  );

test("Access lets a request through only with a token for this app", () =>
  Effect.gen(function* access() {
    const { privateKey, publicKey } = yield* signer;
    const keys = yield* keysFrom(publicKey);
    const mine = yield* signed(privateKey, AUDIENCE);
    const other = yield* signed(privateKey, "other");
    const gate = gateOf(keys, Option.some(SETTINGS), Option.none());
    const tags = yield* tagsOf(gate, [
      arrival(HOST, "/", Option.some(mine)),
      arrival(HOST, "/", Option.some(other)),
      arrival(HOST, "/", Option.none()),
      arrival("localhost:5173", "/", Option.none()),
    ]);

    expect(tags).toStrictEqual(["pass", "refuse", "refuse", "pass"]);
  }).pipe(Effect.runPromise));

test("plover login sends a signed-out person to the sign-in page and keeps its own paths open", () =>
  Effect.gen(function* login() {
    const { publicKey } = yield* signer;
    const keys = yield* keysFrom(publicKey);
    const signedOut = gateOf(keys, Option.none(), Option.some(SIGNED_OUT));
    const signedIn = gateOf(keys, Option.none(), Option.some(SIGNED_IN));
    const unbound = gateOf(keys, Option.none(), Option.some(UNBOUND));
    const outside = yield* tagsOf(signedOut, [
      arrival(HOST, "/", Option.none()),
      arrival(HOST, "/sign-in", Option.none()),
      arrival(HOST, "/_auth/sign-in/magic-link", Option.none()),
    ]);
    const inside = yield* tagsOf(signedIn, [arrival(HOST, "/", Option.none())]);
    const missing = yield* tagsOf(unbound, [arrival(HOST, "/", Option.none())]);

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
    const tags = yield* tagsOf(gateOf(keys, Option.none(), Option.none()), [
      arrival(HOST, "/", Option.none()),
      arrival(HOST, "/", Option.some("token")),
    ]);

    expect(
      pipe(
        tags,
        Arr.every((tag) => tag === "refuse"),
      ),
    ).toBe(true);
  }).pipe(Effect.runPromise));

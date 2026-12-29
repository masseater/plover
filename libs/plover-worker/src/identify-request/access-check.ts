import { Array as Arr, Config, Effect, MutableHashMap, Option, pipe } from "effect";
import { createRemoteJWKSet, errors, jwtVerify } from "jose";
import type { JWTVerifyGetKey } from "jose";

/**
 * @hime5 plover.access-check.access-header
 * @internal
 */
export const ACCESS_HEADER = "cf-access-jwt-assertion";

/** @hime5 plover.access-check.algorithms */
const ALGORITHMS = ["RS256"];

/**
 * @hime5 plover.serve-worker.access-check.access-settings
 * @internal
 */
export type AccessSettings = Readonly<{ teamDomain: string; audience: string }>;

/**
 * @hime5 plover.access-check.keys-of
 * @internal
 */
export type KeysOf = (teamDomain: string) => JWTVerifyGetKey;

/** @hime5 plover.access-check.unread-keys */
const UNREAD_KEYS = ["ERR_JOSE_GENERIC", "ERR_JWKS_INVALID", "ERR_JWKS_TIMEOUT"];

const isRejection = (failure: unknown): boolean =>
  failure instanceof errors.JOSEError && !Arr.contains(UNREAD_KEYS, failure.code);

const issuerOf = (teamDomain: string): string => `https://${teamDomain}`;

/** @internal */
export const accessVerified = (
  token: string,
  { teamDomain, audience }: AccessSettings,
  keysOf: KeysOf,
): Effect.Effect<boolean> =>
  Effect.promise(() =>
    jwtVerify(token, keysOf(teamDomain), {
      issuer: issuerOf(teamDomain),
      audience,
      algorithms: ALGORITHMS,
    }),
  ).pipe(
    Effect.as(true),
    Effect.catchDefect((failure) => {
      if (isRejection(failure)) {
        return Effect.succeed(false);
      }
      return Effect.die(failure);
    }),
  );

/** @hime5 plover.access-check.key-sets */
const keySets = MutableHashMap.empty<string, JWTVerifyGetKey>();

/** @internal */
export const remoteKeys: KeysOf = (teamDomain) =>
  pipe(
    MutableHashMap.get(keySets, teamDomain),
    Option.getOrElse(() => {
      const keys = createRemoteJWKSet(new URL(`${issuerOf(teamDomain)}/cdn-cgi/access/certs`));
      MutableHashMap.set(keySets, teamDomain, keys);
      return keys;
    }),
  );

/**
 * @hime5 plover.access-check.access-settings
 * @internal
 */
export const accessSettings: Effect.Effect<Option.Option<AccessSettings>> = Config.all({
  teamDomain: Config.String("ACCESS_TEAM_DOMAIN"),
  audience: Config.String("ACCESS_AUDIENCE"),
}).pipe(Config.option, Effect.orElseSucceed(Option.none));

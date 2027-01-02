import { Effect, Option, Predicate, Schema, pipe } from "effect";

/**
 * @hime5 plover.trusted-types.policy-name
 * @internal
 */
export const POLICY_NAME = "default";

/** @hime5 plover.trusted-types.rules */
type Rules = Readonly<{
  createScriptURL: (url: string) => string | null;
  createScript: (input: string) => string | null;
}>;

const decodeJson = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

/** @hime5 plover.trusted-types.factory */
interface Factory {
  readonly createPolicy: (name: string, rules: Rules) => unknown;
}

/** @hime5 plover.trusted-types.page */
type Page = Readonly<{ location: Location; trustedTypes?: unknown }>;

const isFactory: Predicate.Refinement<unknown, Factory> = (value): value is Factory =>
  Predicate.hasProperty(value, "createPolicy") && Predicate.isFunction(value.createPolicy);

const isOwnScript = (url: string, { href, origin }: Location): boolean =>
  URL.canParse(url, href) && new URL(url, href).origin === origin;

/** @internal */
export const jsonOnly = (input: string): Option.Option<string> =>
  decodeJson(input).pipe(Option.as(input));

/**
 * @hime5 plover.trusted-types.trust-own-scripts
 * @internal
 */
export const trustOwnScripts: Effect.Effect<void> = Effect.sync(() => {
  const page: Page = globalThis;
  if (isFactory(page.trustedTypes)) {
    page.trustedTypes.createPolicy(POLICY_NAME, {
      createScriptURL: (url) =>
        pipe(
          Option.liftPredicate(url, (candidate) => isOwnScript(candidate, page.location)),
          Option.getOrNull,
        ),
      createScript: (input) => Option.getOrNull(jsonOnly(input)),
    });
  }
});

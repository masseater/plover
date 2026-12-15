import { Option, Predicate, Schema, pipe } from "effect";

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

/** @hime5 plover.trusted-types.decode-json */
const decodeJson = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

/** @hime5 plover.trusted-types.factory */
interface Factory {
  readonly createPolicy: (name: string, rules: Rules) => unknown;
}

/** @hime5 plover.trusted-types.page */
type Page = Readonly<{ location: Location; trustedTypes?: unknown }>;

const isFactory = (value: unknown): value is Factory =>
  Predicate.hasProperty(value, "createPolicy") && Predicate.isFunction(value.createPolicy);

const ownScript = (url: string): string | null =>
  pipe(
    Option.liftPredicate(
      url,
      (candidate) =>
        URL.canParse(candidate, globalThis.location.href) &&
        new URL(candidate, globalThis.location.href).origin === globalThis.location.origin,
    ),
    Option.getOrNull,
  );

/** @internal */
export const jsonOnly = (input: string): string | null =>
  decodeJson(input).pipe(Option.as(input), Option.getOrNull);

/** @internal */
export const trustOwnScripts = (): void => {
  const page: Page = globalThis;
  if (isFactory(page.trustedTypes)) {
    page.trustedTypes.createPolicy(POLICY_NAME, {
      createScriptURL: ownScript,
      createScript: jsonOnly,
    });
  }
};

import { Array as Arr, Option, String as Str, pipe } from "effect";

/**
 * @hime5 plover.webmcp.exposed
 * @internal
 */
export interface Exposed {
  readonly access: Readonly<{ name: string }>;
  readonly impact?: string;
}

/** @internal */
export const wordsOf = (key: string): string =>
  pipe(
    key,
    Str.split("/"),
    Arr.last,
    Option.getOrElse(() => key),
    Str.replaceAll(/(?<lower>[a-z0-9])(?<upper>[A-Z])/gu, "$<lower> $<upper>"),
    Str.toLowerCase,
    Str.capitalize,
  );

/** @internal */
export const toolNameOf = (key: string): string => Str.replaceAll(key, "/", ".");

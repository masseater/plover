import { Array as Arr, pipe } from "effect";
import type { TokenOrValue } from "lightningcss";

/** @internal */
export const wordsIn = (
  type: "ident" | "string",
  tokens: readonly TokenOrValue[],
): readonly string[] =>
  pipe(
    tokens,
    Arr.flatMap((token) => {
      if (token.type === "token" && token.value.type === type) {
        return [token.value.value];
      }
      return [];
    }),
  );

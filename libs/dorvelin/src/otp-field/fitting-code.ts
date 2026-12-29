import { Array as Arr, Predicate, String as Str, pipe } from "effect";

/** @stability experimental */
export const fittingCode = (text: string, pattern: string | undefined): string => {
  if (Predicate.isUndefined(pattern)) {
    return text;
  }
  const wanted = new RegExp(`^${pattern}$`, "u");
  return pipe(
    Str.split(text, ""),
    Arr.filter((character) => wanted.test(character)),
    Arr.join(""),
  );
};

/** @hime5 dorvelin.otp-field.rules */
const RULES = {
  numeric: "[0-9]",
  alpha: "[a-zA-Z]",
  alphanumeric: "[a-zA-Z0-9]",
  none: String.raw`\S`,
} as const;

/** @hime5 dorvelin.otp-field.code-shape */
interface CodeShape {
  readonly length: number;
  readonly pattern?: string | undefined;
  readonly validationType?: keyof typeof RULES | undefined;
}

/** @internal */
export const fits = (
  code: string,
  { length, pattern, validationType = "numeric" }: CodeShape,
): boolean => {
  const wanted = pattern ?? RULES[validationType];
  return Str.length(code) <= length && fittingCode(fittingCode(code, RULES.none), wanted) === code;
};

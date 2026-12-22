import { String as Str } from "effect";

/** @internal */
export const underBase =
  (base: string) =>
  (file: string): string => {
    if (Str.endsWith("/")(base)) {
      return `${base}${file}`;
    }
    return `${base}/${file}`;
  };

import { String as Str, pipe } from "effect";

/** @internal */
export const ogImageOf = (base: string, page: string): string => {
  const relative = pipe(page, Str.slice(base.length));
  if (relative === "" || Str.endsWith("/")(relative)) {
    return `${base}_og/${relative}index.png`;
  }
  return `${base}_og/${relative}.png`;
};

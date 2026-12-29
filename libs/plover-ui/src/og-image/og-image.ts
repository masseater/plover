import { String as Str, pipe } from "effect";

import { underBase } from "#/under-base/index.ts";

/** @internal */
export const ogImageOf = (base: string, page: string): string => {
  const file = underBase(base);
  const relative = pipe(page, Str.slice(file("").length));
  if (relative === "" || Str.endsWith("/")(relative)) {
    return file(`_og/${relative}index.png`);
  }
  return file(`_og/${relative}.png`);
};

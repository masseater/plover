import { Option, String as Str, pipe } from "effect";

import { base } from "#/remotes/index.ts";

/** @hime5 plover.next-path.next */
const NEXT = "next";

const isLocalPath = (path: string): boolean =>
  Str.startsWith("/")(path) && !Str.startsWith("//")(path) && !Str.startsWith("/\\")(path);

/** @internal */
export const nextPath = (search: string): string =>
  pipe(
    Option.fromNullishOr(new URLSearchParams(search).get(NEXT)),
    Option.filter(isLocalPath),
    Option.getOrElse(() => base),
  );

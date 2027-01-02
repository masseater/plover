import { Option, String as Str, pipe } from "effect";

import { base } from "#/remotes/index.ts";

/** @hime5 plover.next-page.next-page-param */
const NEXT_PAGE_PARAM = "next";

const isOn =
  (here: string) =>
  (path: string): boolean =>
    Str.startsWith("/")(path) &&
    URL.canParse(path, here) &&
    new URL(path, here).origin === new URL(here).origin;

/** @internal */
export const nextPage = (here: string): string =>
  pipe(
    Option.fromNullishOr(new URL(here).searchParams.get(NEXT_PAGE_PARAM)),
    Option.filter(isOn(here)),
    Option.getOrElse(() => base),
    (path) => new URL(path, here).href,
  );

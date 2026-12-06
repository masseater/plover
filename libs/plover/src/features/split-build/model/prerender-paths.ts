import { Array as Arr, Effect, FileSystem, Option, Path, String as Str, pipe } from "effect";
import type { PlatformError } from "effect";

const LINK = /href="(?<href>[^"#?]*)/gu;
const EXTENSION = /\.[a-z0-9]+$/iu;
const TRAILING_SLASH = /\/$/u;

/** @internal */
export const PRERENDER_HEADER = "x-plover-prerender";

/** @internal */
export const PRERENDER_LIST = "_prerender";

/** @internal */
export const withoutTrailingSlash = (base: string): string =>
  pipe(base, Str.replace(TRAILING_SLASH, ""));

/** @internal */
export const pagePath =
  (base: string) =>
  (path: string): string => {
    if (path === "/") {
      return base;
    }
    return `${withoutTrailingSlash(base)}${path}`;
  };

const isPageLink =
  (base: string) =>
  (href: string): boolean =>
    Str.startsWith(base)(href) && !EXTENSION.test(href) && !Str.startsWith(`${base}_`)(href);

const hrefOf = (match: RegExpMatchArray): readonly string[] =>
  pipe(
    Option.fromNullishOr(match.groups),
    Option.flatMap((groups) => Option.fromNullishOr(groups["href"])),
    Option.toArray,
  );

/** @internal */
export const linksOf =
  (base: string) =>
  (html: string): readonly string[] =>
    pipe(
      Arr.fromIterable(Str.matchAll(LINK)(html)),
      Arr.flatMap(hrefOf),
      Arr.filter(isPageLink(base)),
      Arr.dedupe,
    );

/** @internal */
export const fileOf = (base: string, page: string): string => {
  const relative = pipe(page, Str.slice(base.length));
  if (relative === "" || Str.endsWith("/")(relative)) {
    return `${relative}index.html`;
  }
  return `${relative}.html`;
};

/** @internal */
export interface PrerenderTarget {
  readonly root: string;
  readonly worker: string;
  readonly client: string;
  readonly base: string;
}

/** @internal */
export const writtenFile = (
  target: PrerenderTarget,
  name: string,
  html: string,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* write() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = path.join(target.client, name);
    yield* fs.makeDirectory(path.dirname(file), { recursive: true });
    yield* fs.writeFileString(file, html);
  });

/** @internal */
export const written = (
  target: PrerenderTarget,
  page: string,
  html: string,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  writtenFile(target, fileOf(target.base, page), html);
